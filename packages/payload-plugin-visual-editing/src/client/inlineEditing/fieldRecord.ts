import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { VeEdit, VeEditedField, VeEditorState } from "../../shared/protocol.js";

import { CHANGED_ELSEWHERE, isRichTextEdit } from "../../shared/fieldEdit.js";
import { readPostedEditorState } from "../../shared/richText/postedEditorState.js";
import { isSameValue } from "../../shared/sameValue.js";

export type EditStatus = "failed" | "in-form" | "saved" | "saving" | "unsaved";

export type EditValue = string | VeEditorState;

export type OnSaveEnded = (isSaved: boolean) => void;

export type WaitingEdit = {
  edit: VeEdit;
  timer: ReturnType<typeof setTimeout> | null;
  onDelivered?: () => void;
  isGivenBack?: boolean;
};

export type FailedEdit = { refusal: SaveRefusal } & ({ edit: VeEdit } | { askAgain: () => void });

type SavedEdit = { startedFrom: EditValue; sent: EditValue; stored: EditValue };

export type EndpointAnswer = { refusal: SaveRefusal | null; stored: unknown; autosaves: boolean };

const valueOf = (edit: VeEdit): EditValue => (isRichTextEdit(edit) ? edit.state : edit.value);

const storedValueOf = (edit: VeEdit, stored: unknown): EditValue => {
  if (isRichTextEdit(edit)) return readPostedEditorState(stored) ?? edit.state;
  return typeof stored === "string" ? stored : edit.value;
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

export type FieldState = "waiting" | "in-form" | "on-the-way" | "failed" | "saved";

export type FieldRecord = {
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

export const newRecord = (address: string): FieldRecord => ({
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

export const stateOf = (record: FieldRecord): FieldState => {
  if (record.waiting) return "waiting";
  if (record.heldByTheForm) return "in-form";
  if (record.savesOnTheWay > 0) return "on-the-way";
  return record.failure ? "failed" : "saved";
};

export const STATUS_OF_THE_STATES: readonly (readonly [FieldState, EditStatus])[] = [
  ["waiting", "unsaved"],
  ["in-form", "in-form"],
  ["on-the-way", "saving"],
];

export const isSettled = (record: FieldRecord): boolean =>
  stateOf(record) === "saved" &&
  record.postedToTheForm === null &&
  record.givenToTheForm === undefined &&
  record.latestQueued === null &&
  record.latestPosted === null &&
  record.storedByTheEndpoint === null &&
  record.onSaveEnded === null;

export const isChangedElsewhere = (record: FieldRecord): boolean =>
  record.failure?.refusal === CHANGED_ELSEWHERE;

export const startWaiting = (record: FieldRecord, waiting: WaitingEdit, order: number) => {
  record.waiting = waiting;
  record.waitingSince = order;
};

export const stopWaiting = (record: FieldRecord): WaitingEdit | null => {
  const held = record.waiting;
  if (held?.timer) clearTimeout(held.timer);
  record.waiting = null;
  return held;
};

export const supersede = (record: FieldRecord, onSaveEnded: OnSaveEnded | null) => {
  stopWaiting(record);
  if (!isChangedElsewhere(record)) record.failure = null;
  record.onSaveEnded = onSaveEnded;
};

export const fail = (record: FieldRecord, failure: FailedEdit, order: number) => {
  record.failure = failure;
  record.failedAt = order;
};

export const forgetFailure = (record: FieldRecord) => {
  record.failure = null;
};

export const takeFailure = (record: FieldRecord): FailedEdit => {
  const failure = record.failure as FailedEdit;
  forgetFailure(record);
  return failure;
};

export const deliverToTheForm = (record: FieldRecord, edit: VeEdit) => {
  record.storedByTheEndpoint = null;
  record.givenToTheForm = valueOf(edit);
  forgetFailure(record);
  record.postedToTheForm = edit;
  record.heldByTheForm = edit;
};

export const giveBackToTheForm = (record: FieldRecord, edit: VeEdit) => {
  deliverToTheForm(record, edit);
  record.heldByTheForm = null;
};

export const holdInTheForm = (record: FieldRecord, field: VeEditedField) => {
  forgetFailure(record);
  record.heldByTheForm = field;
};

export const endInTheForm = (record: FieldRecord) => {
  record.heldByTheForm = null;
  record.postedToTheForm = null;
};

export const countSaveOnTheWay = (record: FieldRecord, change: number) => {
  record.savesOnTheWay = Math.max(0, record.savesOnTheWay + change);
};

export const queue = (record: FieldRecord, edit: VeEdit) => {
  record.latestQueued = edit;
  countSaveOnTheWay(record, 1);
};

export const takeTurn = (record: FieldRecord, edit: VeEdit): boolean => {
  countSaveOnTheWay(record, -1);
  if (record.latestQueued !== edit) return false;
  record.latestQueued = null;
  return true;
};

export const startPosting = (record: FieldRecord, edit: VeEdit): VeEdit => {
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

export const takeAnswer = (record: FieldRecord, edit: VeEdit, answer: EndpointAnswer): boolean => {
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
