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
import type { AdminOfThePage, EditRoutes } from "./editRoutes.js";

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

const STATUS_OF_THE_STATES: readonly (readonly [FieldState, EditStatus])[] = [
  ["waiting", "unsaved"],
  ["in-form", "in-form"],
  ["on-the-way", "saving"],
];

const isSettled = (record: FieldRecord): boolean =>
  stateOf(record) === "saved" &&
  record.postedToTheForm === null &&
  record.givenToTheForm === undefined &&
  record.latestQueued === null &&
  record.latestPosted === null &&
  record.storedByTheEndpoint === null &&
  record.onSaveEnded === null;

const isChangedElsewhere = (record: FieldRecord): boolean =>
  record.failure?.refusal === CHANGED_ELSEWHERE;

const startWaiting = (record: FieldRecord, waiting: WaitingEdit, order: number) => {
  record.waiting = waiting;
  record.waitingSince = order;
};

const stopWaiting = (record: FieldRecord): WaitingEdit | null => {
  const held = record.waiting;
  if (held?.timer) clearTimeout(held.timer);
  record.waiting = null;
  return held;
};

const supersede = (record: FieldRecord, onSaveEnded: OnSaveEnded | null) => {
  stopWaiting(record);
  if (!isChangedElsewhere(record)) record.failure = null;
  record.onSaveEnded = onSaveEnded;
};

const fail = (record: FieldRecord, failure: FailedEdit, order: number) => {
  record.failure = failure;
  record.failedAt = order;
};

const forgetFailure = (record: FieldRecord) => {
  record.failure = null;
};

const takeFailure = (record: FieldRecord): FailedEdit => {
  const failure = record.failure as FailedEdit;
  forgetFailure(record);
  return failure;
};

const deliverToTheForm = (record: FieldRecord, edit: VeEdit) => {
  record.storedByTheEndpoint = null;
  record.givenToTheForm = valueOf(edit);
  forgetFailure(record);
  record.postedToTheForm = edit;
  record.heldByTheForm = edit;
};

const holdInTheForm = (record: FieldRecord, field: VeEditedField) => {
  forgetFailure(record);
  record.heldByTheForm = field;
};

const endInTheForm = (record: FieldRecord) => {
  record.heldByTheForm = null;
  record.postedToTheForm = null;
};

const countSaveOnTheWay = (record: FieldRecord, change: number) => {
  record.savesOnTheWay = Math.max(0, record.savesOnTheWay + change);
};

const queue = (record: FieldRecord, edit: VeEdit) => {
  record.latestQueued = edit;
  countSaveOnTheWay(record, 1);
};

const takeTurn = (record: FieldRecord, edit: VeEdit): boolean => {
  countSaveOnTheWay(record, -1);
  if (record.latestQueued !== edit) return false;
  record.latestQueued = null;
  return true;
};

const startPosting = (record: FieldRecord, edit: VeEdit): VeEdit => {
  const saved = record.storedByTheEndpoint ?? undefined;
  const rebased = continuesSaved(edit, saved)
    ? withStartingValue(edit, "base", saved.stored)
    : edit;
  const sentBefore = record.latestPosted ? valueOf(record.latestPosted) : record.givenToTheForm;
  record.latestPosted = edit;
  return sentBefore !== undefined && edit.base !== undefined
    ? withStartingValue(rebased, "sentBefore", sentBefore)
    : rebased;
};

const takeAnswer = (record: FieldRecord, edit: VeEdit, answer: EndpointAnswer): boolean => {
  if (record.latestPosted !== edit) return false;
  record.latestPosted = null;
  if (answer.refusal !== null) return true;
  record.givenToTheForm = undefined;
  endInTheForm(record);
  if (edit.base !== undefined) {
    record.storedByTheEndpoint = {
      sent: valueOf(edit),
      startedFrom: edit.base,
      stored: storedValueOf(edit, answer.stored),
    };
  }
  return true;
};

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
  const { senderOf } = routes;
  const records = new Map<string, FieldRecord>();
  const savedWhenEditsEnd = new Set<string>();
  let changes = 0;
  let saves: Promise<void> = Promise.resolve();
  let pageLeave = nextPageLeave();
  let openEdit: OpenEdit | null = null;
  let isDisposed = false;

  const recordOf = (field: VeEditedField): FieldRecord => {
    const address = editedFieldAddressOf(field);
    const known = records.get(address);
    if (known) return known;
    const record = newRecord(address);
    records.set(address, record);
    return record;
  };

  const recordsIn = (state: FieldState): FieldRecord[] =>
    [...records.values()].filter((record) => stateOf(record) === state);

  const failedInOrder = (): FieldRecord[] =>
    [...records.values()]
      .filter((record) => record.failure !== null)
      .sort((one, other) => one.failedAt - other.failedAt);

  const latestRefusal = (): SaveRefusal | undefined => failedInOrder().at(-1)?.failure?.refusal;

  const isUnsaved = (address: string): boolean => {
    const record = records.get(address);
    return record !== undefined && stateOf(record) !== "saved";
  };

  const isFinished = (field: VeEditedField): boolean => {
    const address = editedFieldAddressOf(field);
    return (
      address !== openEdit?.address && !isUnsaved(address) && !channel.mediaPicks.isAsked(field)
    );
  };

  const releaseFinished = () => {
    routes.releaseFinished(isFinished);
    for (const [address, record] of records) {
      if (isSettled(record)) records.delete(address);
    }
  };

  const report = (status: EditStatus, savedDocument?: VeDocument) => {
    if (isDisposed) return;
    const refusal = latestRefusal();
    if (refusal !== undefined) onStatus("failed", refusal);
    else if (status === "saved" && savedDocument) onStatus(status, undefined, savedDocument);
    else onStatus(status);
    releaseFinished();
  };

  const statusAfterASave = (): EditStatus =>
    STATUS_OF_THE_STATES.find(([state]) => recordsIn(state).length > 0)?.[1] ?? "saved";

  const tellTheAdminItWasWritten = (admin: AdminOfThePage, edit: VeEdit) => {
    const written: VeDocumentWrittenMessage = {
      ...veDocumentOf(edit),
      ...(edit.locale !== undefined && { locale: edit.locale }),
      type: VE_DOCUMENT_WRITTEN_TYPE,
    };
    admin.tell(written);
  };

  const post = async (record: FieldRecord, edit: VeEdit): Promise<PostedAnswer> => {
    if (isChangedElsewhere(record)) {
      return { isLatest: true, isReported: false, refusal: CHANGED_ELSEWHERE };
    }
    const sent = startPosting(record, edit);
    const { admin, caller } = senderOf(edit).endpoint();
    const answer = await postToEndpoint(caller, sent);
    if (!answer.autosaves) savedWhenEditsEnd.add(documentAddressOf(edit));
    const isLatest = takeAnswer(record, edit, answer);
    if (isLatest && answer.refusal === null && admin) tellTheAdminItWasWritten(admin, edit);
    return { isLatest, isReported: admin !== null, refusal: answer.refusal };
  };

  const saveThroughEndpoint = async (edit: VeEdit) => {
    const record = recordOf(edit);
    countSaveOnTheWay(record, 1);
    report("saving");
    const { isLatest, isReported, refusal } = await post(record, edit);
    const isSaved = refusal === null;
    countSaveOnTheWay(record, -1);
    if (isLatest && isSaved) forgetFailure(record);
    else if (isLatest && refusal) fail(record, { edit, refusal }, ++changes);
    report(statusAfterASave(), isLatest && isSaved ? veDocumentOf(edit) : undefined);
    if (isDisposed || !isLatest) return;
    record.onSaveEnded?.(isSaved);
    if (isSaved && !isReported) getCtx().onEdited?.();
  };

  const saveAfter = async (earlierSaves: Promise<void>, edit: VeEdit) => {
    const record = recordOf(edit);
    queue(record, edit);
    await Promise.race([earlierSaves, pageLeave.left]);
    if (takeTurn(record, edit)) await saveThroughEndpoint(edit);
  };

  const deliver = (edit: VeEdit): boolean => {
    const form = senderOf(edit).form();
    if (!form) {
      saves = saveAfter(saves, edit);
      return false;
    }
    deliverToTheForm(recordOf(edit), edit);
    form.tell(messageOf(edit));
    return true;
  };

  const stopWaitingAt = (address: string): WaitingEdit | null => {
    const record = records.get(address);
    return record ? stopWaiting(record) : null;
  };

  const pauseBeforeSending = (edit: VeEdit): number =>
    senderOf(edit).form() ? EDIT_SEND_PAUSE_MS : EDIT_SAVE_PAUSE_MS;

  const isSavedWhenTheEditEnds = (edit: VeEdit): boolean =>
    !senderOf(edit).form() && savedWhenEditsEnd.has(documentAddressOf(edit));

  const isIdle = (): boolean => statusAfterASave() === "saved";

  const deliverWaiting = (address: string) => {
    const held = stopWaitingAt(address);
    if (!held) return;
    held.onDelivered?.();
    if (deliver(held.edit)) report(statusAfterASave());
  };

  const flush = () => {
    const waitingInOrder = recordsIn("waiting").sort(
      (one, other) => one.waitingSince - other.waitingSince
    );
    for (const { address } of waitingInOrder) deliverWaiting(address);
  };

  const drop = (address: string) => {
    if (stopWaitingAt(address) && isIdle()) report("saved");
  };

  const wait = (edit: VeEdit, isPaused: boolean, onDelivered?: () => void) => {
    const record = recordOf(edit);
    supersede(record, null);
    const timer = isPaused
      ? setTimeout(deliverWaiting, pauseBeforeSending(edit), record.address)
      : null;
    startWaiting(record, { edit, onDelivered, timer }, ++changes);
    report("unsaved");
  };

  const send = (edit: VeEdit, onDelivered?: () => void) =>
    wait(edit, !isSavedWhenTheEditEnds(edit), onDelivered);

  const hold = (edit: VeEdit) => wait(edit, false);

  const saveAtOnce = (edit: VeEdit, onSaveEnded: OnSaveEnded) => {
    supersede(recordOf(edit), onSaveEnded);
    deliver(edit);
    report(statusAfterASave());
  };

  const holdInForm = (field: VeEditedField) => {
    holdInTheForm(recordOf(field), field);
    report(statusAfterASave());
  };

  const refuse = (field: VeEditedField, refusal: SaveRefusal) => {
    const record = records.get(editedFieldAddressOf(field));
    const edit = record?.postedToTheForm;
    if (!record || !edit) return;
    fail(record, { edit, refusal }, ++changes);
    report("failed");
  };

  const refuseAsked = (field: VeEditedField, refusal: SaveRefusal, askAgain: () => void) => {
    fail(recordOf(field), { askAgain, refusal }, ++changes);
    report("failed");
  };

  const settle = ({ document: saved, isSave }: DocumentNews) => {
    const heldByTheForm = [...records.values()].filter((record) => record.heldByTheForm);
    if (!isSave || heldByTheForm.length === 0) return;
    for (const record of heldByTheForm) {
      if (saved && record.heldByTheForm && !isSavedWith(record.heldByTheForm, saved)) continue;
      endInTheForm(record);
    }
    if (heldByTheForm.every((record) => !record.heldByTheForm)) report(statusAfterASave());
  };

  const open = (field: VeEditedField): OpenEdit => {
    const opened = { address: editedFieldAddressOf(field) };
    openEdit = opened;
    releaseFinished();
    routes.pin(field);
    return opened;
  };

  const close = (opened: OpenEdit) => {
    if (openEdit === opened) openEdit = null;
    releaseFinished();
  };

  const tellTheAdminTheEditEnded = (field: VeEditedField) => {
    const message: VeRichTextEditEndedMessage = { ...field, type: VE_RICH_TEXT_EDIT_ENDED_TYPE };
    senderOf(field).form()?.tell(message);
  };

  const askAdmin = (
    admin: AdminOfThePage,
    field: VeEditedField,
    image: ShownImage,
    chosen?: ChosenOnThePage
  ) => {
    const request: VePickMediaMessage = {
      ...field,
      ...(chosen && { mediaId: chosen.media.id }),
      type: VE_PICK_MEDIA_TYPE,
    };
    const isNewlyAsked = admin.pickMedia(request, {
      answered(picked) {
        image.show(picked);
        holdInForm(field);
      },
      cancelled: releaseFinished,
      refused(refusal) {
        if (chosen) refuseAsked(field, refusal, chosen.useAgain);
        image.openField();
      },
    });
    if (!isNewlyAsked) return;
    setTimeout(releaseFinished, MEDIA_PICK_TIME_LIMIT_MS);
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
    const form = senderOf(field).form();
    const useAgain = () => useMedia(field, image, media);
    if (form) askAdmin(form, field, image, { media, useAgain });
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

      const sender = senderOf(field);
      const goesToTheAdmin = () => sender.form() !== null;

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
          const drawer = senderOf(field).drawer();
          if (!drawer) return false;
          askAdmin(drawer, field, image);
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
      const refused = failedInOrder().map(takeFailure);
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
