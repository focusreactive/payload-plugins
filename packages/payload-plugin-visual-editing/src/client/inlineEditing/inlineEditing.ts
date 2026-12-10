import { type Translate, translateEnglish } from "../../translations/translate.js";
import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { BadgeAction } from "../overlay/editBadge.js";
import type { VeEditedField } from "../../shared/protocol.js";
import type { FieldMatch, FieldTracker } from "../overlay/fieldTracker.js";
import type { ClickTaken } from "../overlay/editTargets.js";
import type { EditStatus } from "./editTransport.js";
import type { OwnerOptions } from "../documents/owners.js";
import type { OwnerOf } from "../overlay/editBadge.js";
import type { TargetMark } from "../overlay/constants.js";
import type { TargetConfig } from "../overlay/targetRegistry.js";
import type { OpenForms, OtherDocuments } from "./pageFields.js";
import type { RichTextEditorLoader } from "./richTextEditor.js";
import type { KeptClear, SavedDocument, SaveStatus } from "./saveStatus.js";
import type { BuildAdminEditUrl } from "../../shared/buildAdminEditUrl.js";
import type { VeDocument } from "../../shared/protocol.js";
import type { BuildImageUrl } from "./shownImage.js";
import type { RowInTheAdmin, RowOperations } from "../rows/rowOperations.js";

import { documentAddressOf, veDocumentOf } from "../../shared/veDocument.js";
import { createDocuments } from "../documents/documents.js";
import { createOwners } from "../documents/owners.js";
import { CLICK_LEFT_TO_THE_PAGE } from "../overlay/editTargets.js";
import { createAdminEditChannel } from "./adminEditChannel.js";
import { createAdminForms } from "./adminForms.js";
import { createEditRoutes, endpointsOf } from "./editRoutes.js";
import { createEditTransport } from "./editTransport.js";
import { createImageReplacement } from "./imageReplacement.js";
import { createPageFields, isPageField } from "./pageFields.js";
import { createOpeningLoader } from "./openingLoader.js";
import { createRichTextEditing } from "./richTextEditing.js";
import { createSaveStatus } from "./saveStatus.js";
import { adminUrlIn } from "../../shared/buildAdminEditUrl.js";
import { buildOverlayClickHandler } from "../overlayClickHandler.js";
import { opensInTheAdmin } from "../visualEditingField.js";
import { createRowOperations } from "../rows/rowOperations.js";
import type { InterruptedTextEdit } from "./textEditing.js";

import { createTextEditing } from "./textEditing.js";

export type InlineEditingCtx = OwnerOptions & {
  adminOrigin: string;
  adminBasePath: string;
  buildAdminEditUrl: BuildAdminEditUrl;
  payloadApi: string;
  locale?: string;
  inlineEditing: boolean;
  onEdited?: () => void;
  richTextEditor?: RichTextEditorLoader;
  buildImageUrl?: BuildImageUrl;
  otherDocuments?: OtherDocuments;
  rowOperations?: boolean;
  t?: Translate;
};

export const SAVES_ON_DISPOSE_TIME_LIMIT_MS = 10_000;

export const ADMIN_ANSWER_GRACE_MS = 2000;

const settledOrOverdue = async (saves: Promise<void>): Promise<void> => {
  let overdue: ReturnType<typeof setTimeout> | undefined;
  const timeLimit = new Promise<void>((resolve) => {
    overdue = setTimeout(resolve, SAVES_ON_DISPOSE_TIME_LIMIT_MS);
  });
  await Promise.race([saves, timeLimit]);
  clearTimeout(overdue);
};

const PAGE_LEFT_EVENT = "pagehide";
const VISIBILITY_EVENT = "visibilitychange";
const HIDDEN = "hidden";

export interface InlineEditing {
  markOf(target: HTMLElement, config: TargetConfig): TargetMark;
  marksChanged(listener: () => void): () => void;
  opensInANewTab(document: VeDocument): boolean;
  editInPlace(target: HTMLElement, event: MouseEvent, openField: () => void): ClickTaken;
  actionOf(target: HTMLElement): BadgeAction | null;
  ownerOf: OwnerOf;
  rows: RowOperations;
  showStatusAt(element: Element, keptClear?: KeptClear): void;
  placeStatus(): void;
  isReadOnly(document: VeDocument): boolean;
  onDocumentsAnswered(listener: () => void): () => void;
  sync(): void;
  dispose(): void;
}

const resolvesInTheAdmin = (document: VeDocument): boolean =>
  document.kind === "global" || (document.docId !== undefined && document.docId !== "");

const CONTROL = "a, button";

const NESTED_CONTROLS = 'a, button, input, select, textarea, [role="button"], [role="link"]';

const DRAWN = "svg, img, picture, video, canvas, audio, object, iframe";

const isOnWhatThePageDrawsInAControl = ({ textNode }: FieldMatch, event: MouseEvent): boolean => {
  const textElement = textNode.parentElement;
  const control = textElement?.closest(CONTROL);
  const hit = event.target instanceof Element ? event.target : null;
  if (!textElement || !control || control === textElement || !hit) return false;
  if (textElement.contains(hit) || !control.contains(hit)) return false;
  const nested = hit.closest(NESTED_CONTROLS);
  if (nested && nested !== control && control.contains(nested)) return true;
  const drawn = hit.closest(DRAWN);
  return drawn !== null && control.contains(drawn);
};

export const EDIT_RESUMED_WITHIN_MS = 1500;

const isTheSameField = (one: FieldMatch, other: FieldMatch): boolean =>
  documentAddressOf(one) === documentAddressOf(other) &&
  (one.key ?? one.path) === (other.key ?? other.path);

const hasTheFocusMovedOn = (rendered: Element): boolean => {
  const focused = rendered.ownerDocument.activeElement;
  const isNowhere = focused === null || focused === rendered.ownerDocument.body;
  return !isNowhere && !rendered.contains(focused);
};

export function createInlineEditing(
  tracker: FieldTracker,
  getCtx: () => InlineEditingCtx,
  openForms: OpenForms | null
): InlineEditing {
  const t: Translate = (key, vars) => (getCtx().t ?? translateEnglish)(key, vars);
  const fields = new Map<Element, FieldMatch>();
  let saveStatus: SaveStatus | null = null;
  let savedDocumentOf: ((document: VeDocument) => SavedDocument | null) | null = null;

  const showStatus = (status: EditStatus, refusal?: SaveRefusal, saved?: VeDocument) => {
    saveStatus?.show(status, refusal, saved && savedDocumentOf?.(saved));
  };

  const adminForms = createAdminForms(window, () => getCtx().adminOrigin);

  const channel = createAdminEditChannel(window, () => getCtx().adminOrigin);

  const routes = createEditRoutes({
    adminForms,
    editsOtherDocuments: () => getCtx().otherDocuments !== "admin",
    onEdited: () => getCtx().onEdited?.(),
    endpoints: endpointsOf(channel, () => getCtx().payloadApi, window),
    holdsAnyForm: () => openForms?.holdsAnyForm() ?? false,
    win: window,
  });

  const transport = createEditTransport(getCtx, showStatus, routes, channel);

  let isTheTurnOfTheAdminOver = false;

  const documentsAnsweredListeners = new Set<() => void>();
  const markListeners = new Set<() => void>();
  const tellMarksChanged = () => {
    for (const listener of markListeners) listener();
  };

  const documents = createDocuments({
    callerOf: () => routes.endpointOfDocuments(isTheTurnOfTheAdminOver),
    getLocale: () => getCtx().locale,
    onAnswered: () => {
      for (const listener of documentsAnsweredListeners) listener();
      tellMarksChanged();
    },
  });
  adminForms.onTold(documents.askWanted);
  adminForms.onTold(tellMarksChanged);
  const askOnceTheAdminHadItsTurn = setTimeout(() => {
    isTheTurnOfTheAdminOver = true;
    documents.askWanted();
  }, ADMIN_ANSWER_GRACE_MS);

  const shownDocuments = new Map<string, VeDocument>();
  const askForShownDocuments = () => {
    if (getCtx().inlineEditing) documents.want(shownDocuments.values());
  };

  const owners = createOwners({
    documentOfTheForm: () => (routes.currentAdmin() ? adminForms.takesEdits() : null),
    getOptions: getCtx,
    infoOf: documents.infoOf,
  });

  savedDocumentOf = (document) => {
    const name = owners.isPrimary(document) ? null : owners.nameOf(document);
    if (!name) return null;
    const { adminBasePath, adminOrigin, buildAdminEditUrl, locale } = getCtx();
    const identity = { ...document, path: "" };
    const href = adminUrlIn(adminOrigin, buildAdminEditUrl({ ...identity, adminBasePath, locale }));
    return {
      href,
      name,
      open: buildOverlayClickHandler({ ...identity, adminOrigin, href, locale }),
    };
  };

  const pageFields = createPageFields({
    getLocale: () => getCtx().locale,
    infoOf: documents.infoOf,
    isNextToAdmin: () => routes.currentAdmin() !== null,
    isOtherDocument: owners.isOther,
    isPrimaryKnown: () => owners.isPrimaryKnown() || (openForms?.holdsAnyForm() ?? false),
    openForms,
    otherDocuments: () => getCtx().otherDocuments ?? "admin",
    routeOf: adminForms.routeOf,
  });

  const editedFieldOf = (match: FieldMatch): VeEditedField | null => {
    const answer = pageFields.fieldOf(match);
    return isPageField(answer) ? answer.field : null;
  };

  const isPlainTextOfThePage = (match: FieldMatch): boolean =>
    match.richText === undefined && editedFieldOf(match) !== null;

  const textEditing = createTextEditing({ beginEdit: transport.beginEdit, tracker });

  const openingLoader = createOpeningLoader(document, t);
  const richTextEditing = createRichTextEditing({
    beginEdit: transport.beginEdit,
    channel,
    endOtherEdits: () => textEditing.commit(),
    getCtx,
    loader: openingLoader,
    t,
    pageFields,
    senderOf: routes.senderOf,
    tracker,
  });
  const imageReplacement = createImageReplacement({
    beginImageEdit: transport.beginImageEdit,
    getCtx,
    isInsideRichText: richTextEditing.isInsideRichText,
    t,
    mediaApiOf: (field) => routes.senderOf(field).mediaApi(),
    pageFields,
    tracker,
  });
  saveStatus = createSaveStatus(document, transport.retry, undefined, t);

  const rowInTheAdmin = (rowsDocument: VeDocument, { key, path }: RowInTheAdmin) => {
    const { adminBasePath, adminOrigin, buildAdminEditUrl, locale } = getCtx();
    const identity = { ...veDocumentOf(rowsDocument), key, path };
    const href = adminUrlIn(adminOrigin, buildAdminEditUrl({ ...identity, adminBasePath, locale }));
    return { href, open: buildOverlayClickHandler({ ...identity, adminOrigin, href, locale }) };
  };

  const rows = createRowOperations({
    executorOf(rowsDocument) {
      const { inlineEditing, rowOperations = true } = getCtx();
      return inlineEditing && rowOperations
        ? routes.rowExecutorOf(rowsDocument, isTheTurnOfTheAdminOver)
        : null;
    },
    getLocale: () => getCtx().locale,
    t,
    notify: (notice) => saveStatus?.notify(notice),
    openRow(rowsDocument, row) {
      const { href, open } = rowInTheAdmin(rowsDocument, row);
      if (!routes.currentAdmin()) return window.open(href, "_blank") !== null;
      open(new MouseEvent("click"));
      return true;
    },
    rowInTheAdminOf: (rowsDocument, row) => ({
      ...rowInTheAdmin(rowsDocument, row),
      name: owners.nameOf(rowsDocument) ?? "",
    }),
    savedDocumentOf: (rowsDocument) => savedDocumentOf?.(rowsDocument) ?? null,
    withdraw: (label) => saveStatus?.withdraw(label),
  });
  channel.onNotSaved((rowsDocument) => rows.tellNotSaved(rowsDocument));

  const textFieldEditedHereOf = (match: FieldMatch | undefined): VeEditedField | null => {
    const answer = match && pageFields.editableFieldOf(match, "text");
    return answer && isPageField(answer) ? answer.field : null;
  };

  let interruptedEdit: (InterruptedTextEdit & { until: number }) | null = null;

  const resumeIn = (matches: readonly FieldMatch[]) => {
    const interrupted = interruptedEdit;
    if (!interrupted) return;
    if (Date.now() > interrupted.until) {
      interruptedEdit = null;
      return;
    }
    const rendered = matches.find(
      (match) => match.holder?.isConnected && isTheSameField(match, interrupted.match)
    );
    const field = rendered && textFieldEditedHereOf(rendered);
    if (!rendered?.holder || !field) return;
    interruptedEdit = null;
    if (!textEditing.isIdle() || hasTheFocusMovedOn(rendered.holder)) return;
    const { left, top } = rendered.holder.getBoundingClientRect();
    const { caret, text } = interrupted;
    textEditing.begin(rendered, field, { x: left, y: top }, caret, text);
  };

  const stopTracking = tracker.subscribe({
    onFields: (_root, matches) => {
      for (const match of matches) {
        if (match.holder && isPlainTextOfThePage(match)) fields.set(match.holder, match);
      }
      resumeIn(matches);
      for (const match of matches) {
        shownDocuments.set(documentAddressOf(match), veDocumentOf(match));
      }
      askForShownDocuments();
    },
    onContentRemoved: () => {
      const interrupted = textEditing.endIfRemoved();
      if (interrupted)
        interruptedEdit = { ...interrupted, until: Date.now() + EDIT_RESUMED_WITHIN_MS };
      richTextEditing.endIfRemoved();
    },
    onNodesReleased: (matches) => {
      for (const match of matches) {
        if (match.holder && fields.get(match.holder) === match) fields.delete(match.holder);
      }
    },
  });

  const saveBeforeThePageIsLeft = () => {
    richTextEditing.commitBeforeThePageIsHidden();
    transport.leavePage();
  };
  const saveBeforeThePageIsHidden = () => {
    if (document.visibilityState === HIDDEN) saveBeforeThePageIsLeft();
  };
  window.addEventListener(PAGE_LEFT_EVENT, saveBeforeThePageIsLeft);
  document.addEventListener(VISIBILITY_EVENT, saveBeforeThePageIsHidden);

  const endEdits = () => {
    textEditing.commit();
    richTextEditing.commit();
  };

  const editTextInPlace = (
    match: FieldMatch,
    field: VeEditedField,
    event: MouseEvent,
    caret?: number
  ): boolean => {
    richTextEditing.commit();
    return textEditing.begin(match, field, { x: event.clientX, y: event.clientY }, caret);
  };

  const editSplitTextInPlace = (target: HTMLElement, event: MouseEvent): boolean | null =>
    tracker.editSplitText(target, { x: event.clientX, y: event.clientY }, (match) => {
      const field = textFieldEditedHereOf(match);
      return field && ((joined, caret) => editTextInPlace(joined, field, event, caret));
    });

  const disposeOnceSaved = async (saves: Promise<void>) => {
    await settledOrOverdue(saves);
    channel.dispose();
  };

  const markOf = (
    target: HTMLElement,
    { document, key, locale, path }: TargetConfig
  ): TargetMark => {
    if (!getCtx().inlineEditing || !resolvesInTheAdmin(document)) return "inline";
    const shown = fields.get(target);
    const marker = {
      ...document,
      path,
      ...(key !== undefined && { key }),
      ...(locale !== undefined && { locale }),
      ...(shown?.showsPartOfTheValue && { showsPartOfTheValue: true as const }),
    };
    const undecided = (["text", "rich-text"] as const).every((kind) => {
      const answer = pageFields.editableFieldOf(marker, kind);
      return !isPageField(answer) && answer.notEditable === "primary-not-known";
    });
    if (undecided) return "inline";
    const editsHere =
      !opensInTheAdmin(target) &&
      (["text", "rich-text"] as const).some((kind) =>
        isPageField(pageFields.editableFieldOf(marker, kind))
      );
    if (editsHere) return "inline";
    return owners.isOther(document) ? "global" : "admin";
  };

  const takeTheClick = (
    target: HTMLElement,
    event: MouseEvent,
    openField: () => void
  ): ClickTaken => {
    interruptedEdit = null;
    if (!getCtx().inlineEditing || opensInTheAdmin(target)) return false;
    const match = fields.get(target);
    const field = textFieldEditedHereOf(match);
    if (match && field && isOnWhatThePageDrawsInAControl(match, event))
      return CLICK_LEFT_TO_THE_PAGE;
    if (textEditing.isEditing(target)) return true;
    if (match && field) return editTextInPlace(match, field, event);
    if (!match) {
      const editedSplitText = editSplitTextInPlace(target, event);
      if (editedSplitText !== null) return editedSplitText;
    }
    return richTextEditing.editInPlace(target, event, openField);
  };

  return {
    actionOf(target) {
      const action = imageReplacement.actionOf(target);
      return (
        action && {
          label: action.label,
          run: (openField) => {
            endEdits();
            saveStatus?.follow(target);
            action.run(openField);
          },
        }
      );
    },
    dispose() {
      imageReplacement.dispose();
      richTextEditing.dispose();
      openingLoader.dispose();
      textEditing.dispose();
      void disposeOnceSaved(transport.dispose());
      adminForms.dispose();
      documents.dispose();
      documentsAnsweredListeners.clear();
      clearTimeout(askOnceTheAdminHadItsTurn);
      window.removeEventListener(PAGE_LEFT_EVENT, saveBeforeThePageIsLeft);
      document.removeEventListener(VISIBILITY_EVENT, saveBeforeThePageIsHidden);
      stopTracking();
      saveStatus?.remove();
    },
    editInPlace(target, event, openField) {
      const taken = takeTheClick(target, event, openField);
      if (taken === true) saveStatus?.follow(target);
      return taken;
    },
    isReadOnly: (document) =>
      getCtx().inlineEditing && documents.infoOf(document)?.reason === "read-only",
    onDocumentsAnswered(listener) {
      documentsAnsweredListeners.add(listener);
      return () => documentsAnsweredListeners.delete(listener);
    },
    markOf,
    opensInANewTab: (document) =>
      routes.currentAdmin() !== null &&
      owners.isOther(document) &&
      adminForms.routeOf(document) !== "admin",
    marksChanged(listener) {
      markListeners.add(listener);
      return () => {
        markListeners.delete(listener);
      };
    },
    ownerOf: (document) => (getCtx().inlineEditing ? owners.ownerOf(document) : null),
    rows,
    placeStatus: () => saveStatus?.placeAgain(),
    showStatusAt(element, keptClear) {
      saveStatus?.withdrawTheAction();
      saveStatus?.follow(element, keptClear);
    },
    sync() {
      if (!getCtx().inlineEditing) endEdits();
      askForShownDocuments();
      tellMarksChanged();
    },
  };
}
