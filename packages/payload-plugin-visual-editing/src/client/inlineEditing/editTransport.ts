import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type {
  VeDocument,
  VeDocumentWrittenMessage,
  VeEdit,
  VeEditedField,
  VeEditorState,
  VeFieldEditMessage,
  VeLiveDocument,
  VeMediaOption,
  VePickMediaMessage,
  VeRichTextEditEndedMessage,
  VeRichTextEditMessage,
  VePickedMedia,
} from "../../shared/protocol.js";
import type { EndpointCaller } from "../../shared/endpointCaller.js";
import type { AdminEditChannel, DocumentNews } from "./adminEditChannel.js";
import type { EditRoutes } from "./editRoutes.js";

import { answerOfReply } from "../../shared/endpointCaller.js";
import { CHANGED_ELSEWHERE, isRichTextEdit, SAVE_FAILED } from "../../shared/fieldEdit.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  VE_DOCUMENT_WRITTEN_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_FIELD_EDIT_TYPE,
  VE_PICK_MEDIA_TYPE,
  VE_RICH_TEXT_EDIT_ENDED_TYPE,
  VE_RICH_TEXT_EDIT_TYPE,
} from "../../shared/protocol.js";
import { readPostedEditorState } from "../../shared/richText/postedEditorState.js";
import { isSameValue } from "../../shared/sameValue.js";
import { documentAddressOf, editedFieldAddressOf, veDocumentOf } from "../../shared/veDocument.js";

import { MEDIA_PICK_TIME_LIMIT_MS } from "./adminEditChannel.js";

export type EditStatus = "failed" | "in-form" | "saved" | "saving" | "unsaved";

export type EditTransportCtx = { payloadApi: string; onEdited?: () => void };

export type OnStatus = (
  status: EditStatus,
  refusal?: SaveRefusal,
  savedDocument?: VeDocument
) => void;

export type EditValue = string | VeEditorState;

export interface FieldEdit<Value extends EditValue> {
  change(value: Value): void;
  hold(value: Value): void;
  goesToTheAdmin(): boolean;
  isUnsaved(): boolean;
  cancel(): void;
  end(): void;
}

export type ShownImage = {
  shownMediaId: string | null;
  show(media: VePickedMedia): (() => void) | null;
  openField(): void;
};

export interface ImageEdit {
  pickInTheDrawer(): boolean;
  use(media: VeMediaOption): void;
}

export interface EditTransport {
  beginEdit(field: VeEditedField, startedFrom: string): FieldEdit<string>;
  beginEdit(field: VeEditedField, startedFrom: VeEditorState): FieldEdit<VeEditorState>;
  beginImageEdit(field: VeEditedField, image: ShownImage): ImageEdit;
  retry(): void;
  leavePage(): void;
  dispose(): Promise<void>;
}

export const EDIT_SEND_PAUSE_MS = 400;

export const EDIT_SAVE_PAUSE_MS = 2000;

type OnSaveEnded = (isSaved: boolean) => void;

type WaitingEdit = {
  edit: VeEdit;
  timer: ReturnType<typeof setTimeout> | null;
  onDelivered?: () => void;
};

type FailedEdit = { refusal: SaveRefusal } & ({ edit: VeEdit } | { askAgain: () => void });

type SavedEdit = { startedFrom: EditValue; sent: EditValue; stored: EditValue };

type FieldState = "waiting" | "in-form" | "on-the-way" | "failed" | "saved";

type FieldRecord = {
  address: string;
  waiting: WaitingEdit | null;
  waitingSince: number;
  failure: FailedEdit | null;
  failedAt: number;
  heldByTheForm: VeEditedField | null;
  postedToTheForm: VeEdit | null;
  givenToTheForm: EditValue | undefined;
  savesOnTheWay: number;
  latestQueued: VeEdit | null;
  latestPosted: VeEdit | null;
  storedByTheEndpoint: SavedEdit | null;
  onSaveEnded: OnSaveEnded | null;
};

const newRecord = (address: string): FieldRecord => ({
  address,
  failedAt: 0,
  failure: null,
  givenToTheForm: undefined,
  heldByTheForm: null,
  latestPosted: null,
  latestQueued: null,
  onSaveEnded: null,
  postedToTheForm: null,
  savesOnTheWay: 0,
  storedByTheEndpoint: null,
  waiting: null,
  waitingSince: 0,
});

const stateOf = (record: FieldRecord): FieldState => {
  if (record.waiting) return "waiting";
  if (record.heldByTheForm) return "in-form";
  if (record.savesOnTheWay > 0) return "on-the-way";
  return record.failure ? "failed" : "saved";
};

const STATUS_OF_THE_STATE: Record<FieldState, EditStatus> = {
  failed: "saved",
  "in-form": "in-form",
  "on-the-way": "saving",
  saved: "saved",
  waiting: "unsaved",
};

const ORDER_OF_THE_STATES: readonly FieldState[] = ["waiting", "in-form", "on-the-way"];

type EndpointAnswer = { refusal: SaveRefusal | null; stored: unknown; autosaves: boolean };

type PostedAnswer = { refusal: SaveRefusal | null; isLatest: boolean; isReported: boolean };

type PageLeave = { left: Promise<void>; leave: () => void };

type OpenEdit = { address: string };

type ChosenOnThePage = { media: VeMediaOption; useAgain(): void };

const nextPageLeave = (): PageLeave => {
  let leave: PageLeave["leave"] | undefined;
  const left = new Promise<void>((resolve) => {
    leave = resolve;
  });
  return { leave: () => leave?.(), left };
};

const isSavedWith = (edit: VeEditedField, saved: VeLiveDocument): boolean =>
  documentAddressOf(edit) === documentAddressOf(saved) &&
  (!edit.locale || !saved.locale || edit.locale === saved.locale);

const messageOf = ({
  base: _base,
  sentBefore: _sentBefore,
  ...edit
}: VeEdit): VeFieldEditMessage | VeRichTextEditMessage =>
  "state" in edit
    ? { ...edit, type: VE_RICH_TEXT_EDIT_TYPE }
    : { ...edit, type: VE_FIELD_EDIT_TYPE };

const valueOf = (edit: VeEdit): EditValue => (isRichTextEdit(edit) ? edit.state : edit.value);

const storedValueOf = (edit: VeEdit, stored: unknown): EditValue => {
  if (isRichTextEdit(edit)) return readPostedEditorState(stored) ?? edit.state;
  return typeof stored === "string" ? stored : edit.value;
};

const editOf = (field: VeEditedField, startedFrom: EditValue | null, value: EditValue): VeEdit => {
  if (typeof value === "string") {
    return { ...field, ...(typeof startedFrom === "string" && { base: startedFrom }), value };
  }
  const base = startedFrom === null || typeof startedFrom === "string" ? {} : { base: startedFrom };
  return { ...field, ...base, state: value };
};

type StartingValue = "base" | "sentBefore";

const withStartingValue = (edit: VeEdit, name: StartingValue, value: EditValue): VeEdit => {
  if (isRichTextEdit(edit)) return typeof value === "string" ? edit : { ...edit, [name]: value };
  return typeof value === "string" ? { ...edit, [name]: value } : edit;
};

const continuesSaved = (edit: VeEdit, saved: SavedEdit | undefined): saved is SavedEdit =>
  saved !== undefined &&
  edit.base !== undefined &&
  (isSameValue(edit.base, saved.startedFrom) || isSameValue(edit.base, saved.sent));

const postToEndpoint = async (caller: EndpointCaller, edit: VeEdit): Promise<EndpointAnswer> => {
  const { answer, refusal } = answerOfReply(await caller.post(VE_FIELD_EDIT_PATH, edit));
  if (refusal || !isPlainObject(answer) || answer.saved !== true) {
    return { autosaves: true, refusal: refusal ?? SAVE_FAILED, stored: undefined };
  }
  return { autosaves: answer.autosave !== false, refusal: null, stored: answer.value };
};

export function createEditTransport(
  getCtx: () => EditTransportCtx,
  onStatus: OnStatus,
  routes: EditRoutes,
  channel: AdminEditChannel
): EditTransport {
  const { formOf } = routes;
  const records = new Map<string, FieldRecord>();
  const savedWhenEditsEnd = new Set<string>();
  let changes = 0;
  let saves: Promise<void> = Promise.resolve();
  let pageLeave = nextPageLeave();
  let openEdit: OpenEdit | null = null;
  let isDisposed = false;

  const recordAt = (address: string): FieldRecord => {
    const known = records.get(address);
    if (known) return known;
    const record = newRecord(address);
    records.set(address, record);
    return record;
  };

  const recordOf = (field: VeEditedField): FieldRecord => recordAt(editedFieldAddressOf(field));

  const recordsIn = (state: FieldState): FieldRecord[] =>
    [...records.values()].filter((record) => stateOf(record) === state);

  const failedInOrder = (): FieldRecord[] =>
    [...records.values()]
      .filter((record) => record.failure !== null)
      .sort((one, other) => one.failedAt - other.failedAt);

  const latestRefusal = (): SaveRefusal | undefined => failedInOrder().at(-1)?.failure?.refusal;

  const isUnsaved = (address: string): boolean => stateOf(recordAt(address)) !== "saved";

  const isFinished = (field: VeEditedField): boolean => {
    const address = editedFieldAddressOf(field);
    return (
      address !== openEdit?.address && !isUnsaved(address) && !channel.mediaPicks.isAsked(field)
    );
  };

  const releaseFinishedRoutes = () => routes.releaseFinished(isFinished);

  const report = (status: EditStatus, savedDocument?: VeDocument) => {
    if (isDisposed) return;
    const refusal = latestRefusal();
    if (refusal !== undefined) onStatus("failed", refusal);
    else if (status === "saved" && savedDocument) onStatus(status, undefined, savedDocument);
    else onStatus(status);
    releaseFinishedRoutes();
  };

  const statusAfterASave = (): EditStatus => {
    const state = ORDER_OF_THE_STATES.find((each) => recordsIn(each).length > 0) ?? "saved";
    return STATUS_OF_THE_STATE[state];
  };

  const fail = (field: VeEditedField, failure: FailedEdit) => {
    const record = recordOf(field);
    record.failure = failure;
    record.failedAt = ++changes;
  };

  const countSaveOnTheWay = (address: string, change: number) => {
    const record = recordAt(address);
    record.savesOnTheWay = Math.max(0, record.savesOnTheWay + change);
  };

  const isChangedElsewhere = (address: string): boolean =>
    recordAt(address).failure?.refusal === CHANGED_ELSEWHERE;

  const rememberSaved = (edit: VeEdit, stored: unknown) => {
    if (edit.base === undefined) return;
    recordOf(edit).storedByTheEndpoint = {
      sent: valueOf(edit),
      startedFrom: edit.base,
      stored: storedValueOf(edit, stored),
    };
  };

  const startingValuesOf = (edit: VeEdit, continued: SavedEdit | null): VeEdit => {
    const record = recordOf(edit);
    const rebased = continued ? withStartingValue(edit, "base", continued.stored) : edit;
    const earlier = record.latestPosted;
    const sentBefore = earlier ? valueOf(earlier) : record.givenToTheForm;
    return sentBefore !== undefined && edit.base !== undefined
      ? withStartingValue(rebased, "sentBefore", sentBefore)
      : rebased;
  };

  const tellTheAdminItWasWritten = (proxy: Window, edit: VeEdit) => {
    const written: VeDocumentWrittenMessage = {
      ...veDocumentOf(edit),
      ...(edit.locale !== undefined && { locale: edit.locale }),
      type: VE_DOCUMENT_WRITTEN_TYPE,
    };
    channel.tell(proxy, written);
  };

  const post = async (edit: VeEdit): Promise<PostedAnswer> => {
    const address = editedFieldAddressOf(edit);
    if (isChangedElsewhere(address)) {
      return { isLatest: true, isReported: false, refusal: CHANGED_ELSEWHERE };
    }
    const record = recordAt(address);
    const saved = record.storedByTheEndpoint ?? undefined;
    const continued = continuesSaved(edit, saved) ? saved : null;
    const posted = startingValuesOf(edit, continued);
    record.latestPosted = edit;
    const proxy = routes.proxyOf(edit);
    const { autosaves, refusal, stored } = await postToEndpoint(routes.endpointOf(edit), posted);
    if (!autosaves) savedWhenEditsEnd.add(documentAddressOf(edit));
    const isLatest = record.latestPosted === edit;
    if (isLatest) record.latestPosted = null;
    if (isLatest && refusal === null) {
      record.givenToTheForm = undefined;
      record.heldByTheForm = null;
      record.postedToTheForm = null;
      rememberSaved(edit, stored);
      if (proxy) tellTheAdminItWasWritten(proxy, edit);
    }
    return { isLatest, isReported: proxy !== null, refusal };
  };

  const saveThroughEndpoint = async (edit: VeEdit) => {
    countSaveOnTheWay(editedFieldAddressOf(edit), 1);
    report("saving");
    const { isLatest, isReported, refusal } = await post(edit);
    const isSaved = refusal === null;
    countSaveOnTheWay(editedFieldAddressOf(edit), -1);
    if (isLatest && isSaved) recordOf(edit).failure = null;
    else if (isLatest && refusal) fail(edit, { edit, refusal });
    report(statusAfterASave(), isLatest && isSaved ? veDocumentOf(edit) : undefined);
    if (isDisposed || !isLatest) return;
    recordOf(edit).onSaveEnded?.(isSaved);
    if (isSaved && !isReported) getCtx().onEdited?.();
  };

  const saveAfter = async (earlierSaves: Promise<void>, edit: VeEdit) => {
    const record = recordOf(edit);
    record.latestQueued = edit;
    countSaveOnTheWay(record.address, 1);
    await Promise.race([earlierSaves, pageLeave.left]);
    countSaveOnTheWay(record.address, -1);
    if (record.latestQueued !== edit) return;
    record.latestQueued = null;
    await saveThroughEndpoint(edit);
  };

  const deliver = (edit: VeEdit) => {
    const adminWindow = formOf(edit);
    if (!adminWindow) {
      saves = saveAfter(saves, edit);
      return;
    }
    const record = recordOf(edit);
    record.storedByTheEndpoint = null;
    record.givenToTheForm = valueOf(edit);
    record.failure = null;
    record.postedToTheForm = edit;
    record.heldByTheForm = edit;
    channel.tell(adminWindow, messageOf(edit));
  };

  const stopWaiting = (address: string): WaitingEdit | null => {
    const record = recordAt(address);
    const held = record.waiting;
    if (held?.timer) clearTimeout(held.timer);
    record.waiting = null;
    return held;
  };

  const wait = (address: string, held: WaitingEdit) => {
    const record = recordAt(address);
    record.waiting = held;
    record.waitingSince = ++changes;
  };

  const pauseBeforeSending = (edit: VeEdit): number =>
    formOf(edit) ? EDIT_SEND_PAUSE_MS : EDIT_SAVE_PAUSE_MS;

  const isSavedWhenTheEditEnds = (edit: VeEdit): boolean =>
    !formOf(edit) && savedWhenEditsEnd.has(documentAddressOf(edit));

  const isIdle = (): boolean => statusAfterASave() === "saved";

  const deliverWaiting = (address: string) => {
    const held = stopWaiting(address);
    if (!held) return;
    held.onDelivered?.();
    deliver(held.edit);
    if (formOf(held.edit)) report(statusAfterASave());
  };

  const supersede = (address: string) => {
    stopWaiting(address);
    if (!isChangedElsewhere(address)) recordAt(address).failure = null;
  };

  const flush = () => {
    const waitingInOrder = recordsIn("waiting").sort(
      (one, other) => one.waitingSince - other.waitingSince
    );
    for (const { address } of waitingInOrder) deliverWaiting(address);
  };

  const drop = (address: string) => {
    if (stopWaiting(address) && isIdle()) report("saved");
  };

  const send = (edit: VeEdit, onDelivered?: () => void) => {
    const address = editedFieldAddressOf(edit);
    supersede(address);
    recordAt(address).onSaveEnded = null;
    const timer = isSavedWhenTheEditEnds(edit)
      ? null
      : setTimeout(deliverWaiting, pauseBeforeSending(edit), address);
    wait(address, { edit, onDelivered, timer });
    report("unsaved");
  };

  const hold = (edit: VeEdit) => {
    const address = editedFieldAddressOf(edit);
    supersede(address);
    recordAt(address).onSaveEnded = null;
    wait(address, { edit, timer: null });
    report("unsaved");
  };

  const saveAtOnce = (edit: VeEdit, onSaveEnded: OnSaveEnded) => {
    const address = editedFieldAddressOf(edit);
    supersede(address);
    recordAt(address).onSaveEnded = onSaveEnded;
    deliver(edit);
    report(statusAfterASave());
  };

  const holdInForm = (field: VeEditedField) => {
    const record = recordOf(field);
    record.failure = null;
    record.heldByTheForm = field;
    report(statusAfterASave());
  };

  const refuse = (field: VeEditedField, refusal: SaveRefusal) => {
    const edit = recordOf(field).postedToTheForm;
    if (!edit) return;
    fail(edit, { edit, refusal });
    report("failed");
  };

  const refuseAsked = (field: VeEditedField, refusal: SaveRefusal, askAgain: () => void) => {
    fail(field, { askAgain, refusal });
    report("failed");
  };

  const settle = ({ document: saved, isSave }: DocumentNews) => {
    const heldByTheForm = [...records.values()].filter((record) => record.heldByTheForm);
    if (!isSave || heldByTheForm.length === 0) return;
    for (const record of heldByTheForm) {
      if (saved && record.heldByTheForm && !isSavedWith(record.heldByTheForm, saved)) continue;
      record.heldByTheForm = null;
      record.postedToTheForm = null;
    }
    if (heldByTheForm.every((record) => !record.heldByTheForm)) report(statusAfterASave());
  };

  const open = (field: VeEditedField): OpenEdit => {
    const opened = { address: editedFieldAddressOf(field) };
    openEdit = opened;
    releaseFinishedRoutes();
    routes.pin(field);
    return opened;
  };

  const close = (opened: OpenEdit) => {
    if (openEdit === opened) openEdit = null;
    releaseFinishedRoutes();
  };

  const tellTheAdminTheEditEnded = (field: VeEditedField) => {
    const adminWindow = formOf(field);
    const message: VeRichTextEditEndedMessage = { ...field, type: VE_RICH_TEXT_EDIT_ENDED_TYPE };
    if (adminWindow) channel.tell(adminWindow, message);
  };

  const askAdmin = (
    adminWindow: Window,
    field: VeEditedField,
    image: ShownImage,
    chosen?: ChosenOnThePage
  ) => {
    if (channel.mediaPicks.isAsked(field, adminWindow)) return;
    const request: VePickMediaMessage = {
      ...field,
      ...(chosen && { mediaId: chosen.media.id }),
      type: VE_PICK_MEDIA_TYPE,
    };
    channel.mediaPicks.ask(adminWindow, request, {
      answered(picked) {
        image.show(picked);
        holdInForm(field);
      },
      cancelled: releaseFinishedRoutes,
      refused(refusal) {
        if (chosen) refuseAsked(field, refusal, chosen.useAgain);
        image.openField();
      },
    });
    setTimeout(releaseFinishedRoutes, MEDIA_PICK_TIME_LIMIT_MS);
    if (chosen) holdInForm(field);
  };

  const saveMediaThroughEndpoint = (
    field: VeEditedField,
    image: ShownImage,
    media: VeMediaOption
  ) => {
    let putBack = image.show(media);
    const followTheSave = (isSaved: boolean) => {
      if (isSaved) putBack ??= image.show(media);
      else putBack?.();
      if (!isSaved) putBack = null;
    };
    saveAtOnce(editOf(field, image.shownMediaId, String(media.id)), followTheSave);
  };

  const useMedia = (field: VeEditedField, image: ShownImage, media: VeMediaOption) => {
    const adminWindow = formOf(field);
    const useAgain = () => useMedia(field, image, media);
    if (adminWindow) askAdmin(adminWindow, field, image, { media, useAgain });
    else saveMediaThroughEndpoint(field, image, media);
  };

  const stopHearingRefusals = channel.onRefusedEdit(refuse);
  const stopHearingNews = channel.onDocumentNews(settle);

  return {
    beginEdit(field: VeEditedField, startedFrom: EditValue): FieldEdit<EditValue> {
      const opened = open(field);
      const address = editedFieldAddressOf(field);
      const isRichText = typeof startedFrom !== "string";
      let wasChanged = false;
      let wasDelivered = false;

      const goesToTheAdmin = () => formOf(field) !== null;

      const change = (value: EditValue) => {
        wasChanged = true;
        send(editOf(field, startedFrom, value), () => {
          wasDelivered = true;
        });
      };

      const end = () => {
        deliverWaiting(address);
        if (isRichText) tellTheAdminTheEditEnded(field);
        close(opened);
      };

      return {
        cancel() {
          if (wasChanged) {
            drop(address);
            if (wasDelivered || (isRichText && goesToTheAdmin())) {
              send(editOf(field, startedFrom, startedFrom));
            }
          }
          end();
        },
        change,
        end,
        goesToTheAdmin,
        hold(value) {
          if (goesToTheAdmin()) {
            change(value);
            return;
          }
          wasChanged = true;
          hold(editOf(field, startedFrom, value));
        },
        isUnsaved: () => isUnsaved(address),
      };
    },
    beginImageEdit(field, image) {
      const opened = open(field);
      return {
        pickInTheDrawer() {
          const drawerWindow = routes.drawerOf(field);
          if (!drawerWindow) return false;
          askAdmin(drawerWindow, field, image);
          close(opened);
          return true;
        },
        use(media) {
          useMedia(field, image, media);
          close(opened);
        },
      };
    },
    dispose() {
      flush();
      isDisposed = true;
      stopHearingRefusals();
      stopHearingNews();
      return saves;
    },
    leavePage() {
      flush();
      pageLeave.leave();
      pageLeave = nextPageLeave();
    },
    retry() {
      const refused = failedInOrder().map((record) => {
        const failure = record.failure as FailedEdit;
        record.failure = null;
        return failure;
      });
      for (const failure of refused) {
        if ("edit" in failure) deliver(failure.edit);
        else failure.askAgain();
      }
      if ([...records.values()].some((record) => record.heldByTheForm)) {
        report(statusAfterASave());
      }
    },
  };
}
