// The reads: the runs on one document, a page of a run's history, the inbox, the widget's boards,
// the configured workflows. Each needs the `view` capability. Runs and events are read with the
// caller's access, the policy's and the plugin's own rule (`readWorkflows` in access.ts), which
// keeps out runs and events on documents the caller cannot read in the database query itself, so
// pages, counts and totals are the database's.

import { caller } from "@focus-reactive/payload-plugin-guard";
import type {
  CollectionSlug,
  Payload,
  PayloadRequest,
  SelectType,
  TypedUser,
  Where,
} from "payload";

import { decodeAssignees, roleToken, userToken } from "../assignees.js";
import { approvingStages } from "../define.js";
import { findStage } from "../engine/engine.js";
import { WorkflowError } from "../engine/errors.js";
import { HISTORY_IN_VIEW } from "../engine/view.js";
import type {
  InstanceState,
  InstanceView,
  UserActor,
  WorkflowDefinition,
  WorkflowEvent,
} from "../types.js";
import { labelText } from "../vocabulary.js";
import { hiddenCollectionsOf, readWorkflows } from "./access.js";
import { readEvents } from "./events.js";
import { RUNS } from "./guarded.js";
import {
  actingRequest,
  allowedBy,
  assertSubjectCollection,
  definitionOrStandIn,
  holds,
  languageOf,
  loadSubject,
  mayAuthorize,
  presentRun,
  requireUser,
  settingsOf,
  titleIn,
  titleOf,
  viaOf,
} from "./operations.js";
import { publishChecks } from "./publishing.js";
import { latestVersionOf, subjectWhere, versionToken, type InstanceDoc } from "./store.js";

const viewing = async (
  payload: Payload,
  args: { user: TypedUser | null | undefined; req?: PayloadRequest }
): Promise<{ user: TypedUser; req: PayloadRequest }> => {
  const user = requireUser(payload, args.user);
  const req = await actingRequest(payload, user, args.req);
  if (!(await holds(req, "view"))) {
    throw new WorkflowError("not-allowed", "You are not allowed to read workflow runs.");
  }
  return { user, req };
};

const narrowedToReadable = async (req: PayloadRequest, where: Where): Promise<Where | null> => {
  const rule = await readWorkflows({ req });
  if (rule === false) {
    return null;
  }
  return rule === true ? where : { and: [where, rule] };
};

/** The columns a summary needs: everything but the run's state. */
const SUMMARY_SELECT: SelectType = {
  workflow: true,
  subjectCollection: true,
  subjectId: true,
  stage: true,
  status: true,
  assignees: true,
  createdAt: true,
  updatedAt: true,
};

const readRuns = async (
  req: PayloadRequest,
  args: { where: Where; sort: string; page?: number; limit: number; select?: SelectType }
): Promise<InstanceDoc[]> => {
  const where = await narrowedToReadable(req, args.where);
  if (!where) {
    return [];
  }
  const found = await caller(req).find({
    collection: RUNS,
    where,
    depth: 0,
    limit: args.limit,
    page: args.page ?? 1,
    pagination: false,
    sort: args.sort,
    ...(args.select ? { select: args.select } : {}),
  });
  return found.docs as unknown as InstanceDoc[];
};

const countRuns = async (req: PayloadRequest, where: Where): Promise<number> => {
  const narrowed = await narrowedToReadable(req, where);
  return narrowed ? (await caller(req).count({ collection: RUNS, where: narrowed })).totalDocs : 0;
};

/** Rows `[offset, offset + count)` of `where`, newest change first: at most two page reads. */
const runsAt = async (
  req: PayloadRequest,
  where: Where,
  offset: number,
  count: number
): Promise<InstanceDoc[]> => {
  const args = { where, sort: "-updatedAt", limit: count, select: SUMMARY_SELECT };
  const page = Math.floor(offset / count) + 1;
  const skip = offset % count;
  const rows = (await readRuns(req, { ...args, page })).slice(skip);
  if (skip > 0 && rows.length === count - skip) {
    rows.push(...(await readRuns(req, { ...args, page: page + 1 })).slice(0, skip));
  }
  return rows;
};

/** Subject collections whose runs are hidden from the caller, to say so (`READABLE_IDS_CAP`). */
const hiddenOf = (req: PayloadRequest, only?: string): { hiddenCollections?: string[] } => {
  const hidden = hiddenCollectionsOf(req).filter((slug) => only === undefined || slug === only);
  return hidden.length > 0 ? { hiddenCollections: hidden } : {};
};

export interface WorkflowState {
  /** The active runs on this document and the latest finished one, newest first. */
  instances: InstanceView[];
  /** Workflows for this collection that are not running and the caller may start. */
  available: {
    name: string;
    title: string;
    description?: string;
    /** Its stages in order, so the drawer can show what starting it leads to. */
    stages: { name: string; title: string }[];
    /**
     * Publishing the document needs a run of it completed in one of these terminal stages
     * (`requiredToPublish`).
     */
    requiredToPublish?: string[];
  }[];
  /**
   * Set when a workflow on this collection is `requiredToPublish`: whether publishing the
   * document would go through now, else the refusal it would get (the same check the save makes).
   */
  publish?: { clear: boolean; reason?: string };
  /**
   * With `publish`: the document's latest version. Send it as `documentVersion` when firing, so an
   * approval of a document that changed since it was read is refused (`conflict`).
   */
  documentVersion?: string;
  /**
   * Set when runs on this document's collection are hidden from the caller because their read
   * access allows more documents than the plugin resolves (`READABLE_IDS_CAP`).
   */
  hiddenCollections?: string[];
}

/** The runs on one document (the active ones and the latest finished) and what may be started. */
export const getWorkflowState = async (
  payload: Payload,
  args: {
    collection: string;
    id: string | number;
    user: TypedUser | null | undefined;
    /** How the caller comes in; an agent sees steps reserved for a person as not allowed. */
    via?: UserActor["via"];
    /** The caller's request (headers, cookies, locale), for access rules that read it. */
    req?: PayloadRequest;
  }
): Promise<WorkflowState> => {
  const { user, req } = await viewing(payload, args);
  assertSubjectCollection(payload, args.collection);
  const subject = { collection: args.collection, id: String(args.id) };
  const doc = await loadSubject(req, subject, "caller");
  const active = await readRuns(req, {
    where: subjectWhere(subject, true),
    sort: "-createdAt",
    limit: 100,
  });
  const [finished] = await readRuns(req, {
    where: { and: [subjectWhere(subject, false), { status: { not_equals: "active" } }] },
    sort: "-createdAt",
    limit: 1,
  });
  const docs = [...active, ...(finished ? [finished] : [])].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const via = await viaOf(req, args.via);
  const instances = await Promise.all(docs.map((entry) => presentRun(req, entry, doc, user, via)));
  const running = new Set(active.map((entry) => entry.workflow));
  const settings = settingsOf(payload);
  const available: WorkflowState["available"] = [];
  for (const def of settings.workflows) {
    if (!def.collections.includes(args.collection) || running.has(def.name)) {
      continue;
    }
    const mayStart =
      (await mayAuthorize(req, "start", subject)) &&
      (await allowedBy(settings.rules.start, { req, user, workflow: def, ...subject, doc }));
    if (mayStart) {
      const description = labelText(def.description, languageOf(req));
      available.push({
        name: def.name,
        title: titleIn(req, def.title, def.name),
        ...(description ? { description } : {}),
        stages: def.stages.map((stage) => ({
          name: stage.name,
          title: titleIn(req, stage.title, stage.name),
        })),
        ...(approvingStages(def).length > 0 ? { requiredToPublish: approvingStages(def) } : {}),
      });
    }
  }
  const checks = await publishChecks(req, args.collection, subject.id);
  const refusal = checks.find((check) => check.refusal)?.refusal;
  const documentVersion =
    checks.length > 0 ? versionToken(await latestVersionOf(req, subject)) : undefined;
  return {
    instances,
    available,
    ...(checks.length > 0
      ? { publish: { clear: !refusal, ...(refusal ? { reason: refusal } : {}) } }
      : {}),
    ...(documentVersion ? { documentVersion } : {}),
    ...hiddenOf(req, args.collection),
  };
};

/** Most entries one history page returns. */
const HISTORY_PAGE_MAX = 200;

/**
 * A page of a run's history, as the caller may read it (the events' read access): the `limit`
 * entries before the one numbered `before` (default: the latest ones), oldest first, and how many
 * are older still. Entries are numbered 1, 2, … per run (`seq`), so a view's `olderHistory` + 1 is
 * the `before` of the page just older than it. One indexed read, whatever the history's length.
 */
export const getWorkflowHistory = async (
  payload: Payload,
  args: {
    instanceId: string | number;
    /** An entry's `seq`: return entries before it. */
    before?: number;
    limit?: number;
    user: TypedUser | null | undefined;
    req?: PayloadRequest;
  }
): Promise<{ entries: WorkflowEvent[]; older: number }> => {
  const { req } = await viewing(payload, args);
  const limit = Math.min(HISTORY_PAGE_MAX, Math.max(1, Math.floor(args.limit ?? HISTORY_IN_VIEW)));
  const before = args.before === undefined ? undefined : Math.max(1, Math.floor(args.before));
  if (before === 1) {
    return { entries: [], older: 0 };
  }
  const entries = await readEvents(req, args.instanceId, { limit, before, as: "caller" });
  const [first] = entries;
  if (!first) {
    // Every run has at least its `started` entry: none readable means no run the caller may read.
    throw new WorkflowError("unknown-instance", `There is no workflow run "${args.instanceId}".`);
  }
  return { entries, older: first.seq - 1 };
};

export interface InstanceSummary {
  id: string;
  workflow: string;
  workflowTitle: string;
  status: InstanceState["status"];
  stuck?: "unknown-stage";
  stage: { name: string; title: string };
  subject: { collection: string; id: string; title?: string };
  waitingOn: { users: string[]; roles: string[] };
  /** It waits on the caller by name or by one of their roles (not merely open to anyone). */
  waitsOnYou: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListArgs {
  scope: "mine" | "all";
  workflow?: string;
  status?: InstanceState["status"];
  page?: number;
  limit?: number;
  user: TypedUser | null | undefined;
  /** The caller's request (headers, cookies, locale), for access rules that read it. */
  req?: PayloadRequest;
}

export interface InstanceList {
  docs: InstanceSummary[];
  totalDocs: number;
  page: number;
  totalPages: number;
  /** Set when runs are hidden from the caller because of a very large read access set. */
  hiddenCollections?: string[];
}

/** Runs whose stage is still in their workflow's definition: a stuck run can be picked up by nobody. */
const inKnownStage = (workflows: WorkflowDefinition[]): Where => ({
  or: [
    ...workflows.map(
      (def): Where => ({
        and: [
          { workflow: { equals: def.name } },
          { stage: { in: def.stages.map((stage) => stage.name) } },
        ],
      })
    ),
    // Nothing configured: a condition nothing matches.
    ...(workflows.length === 0 ? [{ id: { exists: false } }] : []),
  ],
});

/**
 * Summaries of one page of runs, with their documents' titles: one query per collection on the
 * page, as the caller (latest draft). The runs are already readable (the runs collection's access);
 * a document not found here (deleted, trashed) is shown without a title.
 */
const summarize = async (
  req: PayloadRequest,
  docs: InstanceDoc[],
  waitsOnYou: (doc: InstanceDoc) => boolean
): Promise<InstanceSummary[]> => {
  const titles = new Map<string, string | undefined>();
  const byCollection = new Map<string, Set<string>>();
  for (const doc of docs) {
    const ids = byCollection.get(doc.subjectCollection) ?? new Set<string>();
    byCollection.set(doc.subjectCollection, ids.add(doc.subjectId));
  }
  for (const [collection, ids] of byCollection) {
    const field = req.payload.collections[collection as CollectionSlug]?.config.admin?.useAsTitle;
    if (!field || field === "id") {
      continue;
    }
    const found = await caller(req)
      .find({
        collection: collection as CollectionSlug,
        where: { id: { in: [...ids] } },
        select: { [field]: true },
        depth: 0,
        draft: true,
        limit: ids.size,
        pagination: false,
      })
      .catch(() => ({ docs: [] }));
    for (const subject of found.docs as Record<string, unknown>[]) {
      titles.set(`${collection}:${String(subject.id)}`, titleOf(req.payload, collection, subject));
    }
  }
  return docs.map((doc): InstanceSummary => {
    const def = definitionOrStandIn(req.payload, doc);
    const stage = findStage(def, doc.stage);
    const title = titles.get(`${doc.subjectCollection}:${doc.subjectId}`);
    return {
      id: String(doc.id),
      workflow: doc.workflow,
      workflowTitle: titleIn(req, def.title, def.name),
      status: doc.status,
      ...(stage ? {} : { stuck: "unknown-stage" as const }),
      stage: { name: doc.stage, title: titleIn(req, stage?.title, doc.stage) },
      subject: {
        collection: doc.subjectCollection,
        id: doc.subjectId,
        ...(title === undefined ? {} : { title }),
      },
      waitingOn: decodeAssignees(doc.assignees),
      waitsOnYou: waitsOnYou(doc),
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  });
};

/**
 * The inbox: runs the caller can pick up (`mine`: those waiting on them or one of their roles,
 * then active runs open to anyone) or every run (`all`), newest change first. Paginated, sorted
 * and counted in the database, with the caller's read access: `totalDocs` counts only runs on
 * documents the caller may read, and a deep page costs what the first one does. `mine` is two
 * queries ("waiting on you", "open to anyone"), each counted, read only where the page falls.
 */
export const listWorkflowInstances = async (
  payload: Payload,
  args: ListArgs
): Promise<InstanceList> => {
  const { user, req } = await viewing(payload, args);
  const settings = settingsOf(payload);
  const filters: Where[] = [];
  if (args.workflow) {
    filters.push({ workflow: { equals: args.workflow } });
  }
  if (args.status) {
    filters.push({ status: { equals: args.status } });
  }
  const me = String(user.id);
  const roles = settings.roles(user);
  const waitsOnYou = (doc: InstanceDoc) => {
    const waiting = decodeAssignees(doc.assignees);
    return waiting.users.includes(me) || waiting.roles.some((role) => roles.includes(role));
  };
  const page = Math.max(1, Math.floor(args.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(args.limit ?? 20)));
  const offset = (page - 1) * limit;
  let docs: InstanceDoc[];
  let totalDocs: number;
  if (args.scope === "all") {
    const where: Where = { and: filters };
    totalDocs = await countRuns(req, where);
    docs = offset < totalDocs ? await runsAt(req, where, offset, limit) : [];
  } else {
    // Only an active run waits on anyone (`assignees` is empty otherwise).
    const active: Where[] = [...filters, { status: { equals: "active" } }];
    const waiting: Where = {
      and: [
        ...active,
        {
          or: [
            { assignees: { contains: userToken(me) } },
            ...roles.map((role) => ({ assignees: { contains: roleToken(role) } })),
          ],
        },
      ],
    };
    // Open to anyone: waits on no user and no role, in a stage its workflow still has.
    const open: Where = {
      and: [...active, { assignees: { exists: false } }, inKnownStage(settings.workflows)],
    };
    const first = await countRuns(req, waiting);
    const second = await countRuns(req, open);
    totalDocs = first + second;
    docs = offset < first ? await runsAt(req, waiting, offset, limit) : [];
    const rest = limit - docs.length;
    if (rest > 0 && offset + docs.length < totalDocs) {
      docs.push(...(await runsAt(req, open, Math.max(0, offset - first), rest)));
    }
  }
  return {
    docs: await summarize(req, docs, waitsOnYou),
    totalDocs,
    page,
    totalPages: Math.ceil(totalDocs / limit),
    ...hiddenOf(req),
  };
};

export interface DefinitionSummary {
  name: string;
  title: string;
  description?: string;
  collections: string[];
  /** In order; `final` stages have no transitions: entering one completes the run. */
  stages: { name: string; title: string; final: boolean }[];
}

/** The configured workflows, for the dashboard widget and agents; titles in `language`. */
export const listWorkflowDefinitions = (
  payload: Payload,
  language?: string
): { definitions: DefinitionSummary[] } => ({
  definitions: settingsOf(payload).workflows.map((def) => {
    const description = labelText(def.description, language);
    return {
      name: def.name,
      title: labelText(def.title, language) ?? def.name,
      ...(description ? { description } : {}),
      collections: [...def.collections],
      stages: def.stages.map((stage) => ({
        name: stage.name,
        title: labelText(stage.title, language) ?? stage.name,
        final: (stage.transitions ?? []).length === 0,
      })),
    };
  }),
});

export interface BoardColumn {
  key: string;
  title: string;
  /** Open runs in this column the caller may see. */
  count: number;
  /** The most recently changed of them. */
  runs: InstanceSummary[];
}

export interface Board {
  workflow: DefinitionSummary;
  columns: BoardColumn[];
}

/**
 * The dashboard widget's boards: for the first `boards` workflows (in configured order) with open
 * runs the caller may see, one column per stage that can hold them (and a "stuck" one when runs
 * sit in a stage the workflow no longer has), each counted in the database with its newest
 * `cards` runs. `unshown` counts the open runs of the workflows left out.
 */
export const workflowBoards = async (
  payload: Payload,
  args: {
    user: TypedUser | null | undefined;
    req?: PayloadRequest;
    boards: number;
    cards: number;
    stuckTitle: string;
  }
): Promise<{ boards: Board[]; unshown: number; hiddenCollections?: string[] }> => {
  const { req } = await viewing(payload, args);
  const active: Where = { status: { equals: "active" } };
  const columns: { column: BoardColumn; docs: InstanceDoc[] }[] = [];
  const boards: Board[] = [];
  let unshown = 0;
  for (const def of listWorkflowDefinitions(payload, languageOf(req)).definitions) {
    const ofWorkflow: Where[] = [active, { workflow: { equals: def.name } }];
    const total = await countRuns(req, { and: ofWorkflow });
    if (total === 0) {
      continue;
    }
    if (boards.length >= args.boards) {
      unshown += total;
      continue;
    }
    const board: Board = { workflow: def, columns: [] };
    const known = def.stages.map((stage) => stage.name);
    const stages = [
      ...def.stages
        .filter((stage) => !stage.final)
        .map((stage) => ({ key: stage.name, title: stage.title, stage: { equals: stage.name } })),
      { key: "__stuck", title: args.stuckTitle, stage: { not_in: known } },
    ];
    for (const stage of stages) {
      const where: Where = { and: [...ofWorkflow, { stage: stage.stage }] };
      const count = await countRuns(req, where);
      if (count === 0 && stage.key === "__stuck") {
        continue;
      }
      const docs = count > 0 ? await runsAt(req, where, 0, args.cards) : [];
      const column: BoardColumn = { key: stage.key, title: stage.title, count, runs: [] };
      board.columns.push(column);
      columns.push({ column, docs });
    }
    boards.push(board);
  }
  // One title lookup for every card on every board.
  const all = columns.flatMap((entry) => entry.docs);
  const summaries = new Map(
    (await summarize(req, all, () => false)).map((summary) => [summary.id, summary])
  );
  for (const { column, docs } of columns) {
    column.runs = docs.flatMap((doc) => summaries.get(String(doc.id)) ?? []);
  }
  return { boards, unshown, ...hiddenOf(req) };
};
