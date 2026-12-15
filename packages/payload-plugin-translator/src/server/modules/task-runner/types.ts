import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import type { ListPolicy } from "../../../core/domain/row-pairing/index.js";
import type { TranslationFilter } from "../../../core/domain/selection/index.js";
import type { AuthorisedWork } from "../../shared/access/authorised.js";

/**
 * Document identifier.
 *
 * The plugin is ID-agnostic: it treats every document ID as a string
 * internally, converting once at ingress (the enqueue boundary / write side).
 * Payload coerces the string back to the collection's native PK type on
 * `findByID` / `update`, so number-id (autoincrement) and string-id (uuid/text)
 * collections both work without the plugin ever branching on ID type.
 */
export type ID = string;

/**
 * The runner's own name for a queued run: compared, stored and handed back unparsed. Not a document
 * id. One handle may cover a document's whole locale list or a single locale, depending on the
 * runner, so a caller never assumes either: it compares handles and hands them back.
 */
export type RunHandle = string;

export type TaskStatus = "pending" | "running" | "completed" | "failed" | "abandoned";

/**
 * What a request asked of one target locale. `filters` are the leaf selections whose answers the run
 * intersects; **no filters means every translatable leaf of the document.**
 */
export type TaskInput = {
  filters?: readonly TranslationFilter[];
  lists: ListPolicy;
  document: DocumentAddress;
  sourceLng: string;
  targetLng: string;
  publishOnTranslation: boolean;
  /**
   * Optional scheduled-run time (debounce). When set, the run starts no earlier than this instant;
   * omitted/`undefined` = run as soon as the runner picks it up (every existing caller). Honored by
   * the Payload Jobs runner via `payload.jobs.queue({ waitUntil })`; the sync (dev) runner ignores it
   * and runs immediately.
   */
  waitUntil?: Date;
};

/**
 * One entry per requested target locale — including a locale an existing run already covers, which
 * is being translated and so is owed that run's handle.
 *
 * `work` is the work the runner was given for that locale. `handle` is the runner's own name for
 * it: hand it back to `TaskRunner.stop` unchanged, never parse it.
 *
 * @since 0.16.0
 */
export type EnqueueAssignment = {
  work: AuthorisedWork;
  handle: RunHandle;
};

/** What a handle stands for: the document the run translates, and who asked for it. */
export type RunAssignment = {
  handle: RunHandle;
  document: DocumentAddress;
  /** `null` when nobody was recorded: a runner that keeps no requester, or work started without one. */
  startedBy: { id: string; collection: string } | null;
};

/**
 * Which locale of which run a report is about.
 *
 * @since 2.0.0
 */
export type RunRef = {
  handle: RunHandle;
  targetLng: string;
};

/**
 * What became of one {@link EnqueueAssignment}.
 *
 * A runner forwards a `TaskEvent` to `report` and never switches over it: the plugin owns the
 * states, so one added later breaks no runner.
 *
 * One terminal event per assignment, except a locale already being translated when its run is
 * cancelled: cancelling does not stop work in flight, so it may be reported `cancelled` and still
 * settle `delivered`.
 *
 * `abandoned` is a locale the run gave up before reaching, after another locale's failure ended it.
 */
export type TaskEvent =
  | { state: "queued"; work: AuthorisedWork }
  | { state: "delivered" }
  | { state: "failed"; error: unknown }
  | { state: "abandoned" }
  | { state: "cancelled" };

/**
 * What `TaskRunner.run` and `TaskRunner.retry` answer for one handle. A runner forwards it and
 * never switches over it: a code added later is the plugin's to handle.
 *
 * `could_not_retry` is a run `retry` failed to put back: its store could not be read or written, or
 * the run stopped again while it was being put back.
 */
export type RunResult =
  | { success: true }
  | {
      success: false;
      error: "not_found" | "already_running" | "already_completed" | "could_not_retry";
    };
