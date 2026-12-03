import { getTranslation } from "@payloadcms/translations";
import type {
  FlattenedField,
  PaginatedDocs,
  Payload,
  PayloadRequest,
  SelectType,
  Where,
} from "payload";
import { combineWhereConstraints, formatAdminURL } from "payload/shared";

import {
  DAY,
  DEFAULT_RANGE,
  DEFAULT_RANGES,
  MAX_ROWS,
  OTHER_GROUP,
  RANGE_PARAM,
} from "./constants.js";
import { kitOptions } from "./options.js";
import { kitText } from "./translations.js";
import type {
  AggregateArgs,
  AggregateBucket,
  AggregateGroup,
  AggregateResult,
  Bucket,
  DashboardOptions,
  Range,
} from "./types.js";

type ViewerForced = "overrideAccess" | "user" | "req" | "locale" | "fallbackLocale";
type FindArgs = Parameters<Payload["find"]>[0];

export const PRESETS = "payload-query-presets";

const asViewer = (req: PayloadRequest) => ({
  overrideAccess: false,
  req,
  user: req.user,
  locale: req.locale ?? undefined,
  fallbackLocale: req.fallbackLocale,
});

export const findAsViewer = (
  req: PayloadRequest,
  args: Omit<FindArgs, ViewerForced>
): Promise<PaginatedDocs> => req.payload.find({ ...args, ...asViewer(req) } as FindArgs);

export const listWhere = async (
  req: PayloadRequest,
  collection: string,
  where?: Where
): Promise<Where | undefined> => {
  const config = req.payload.collections[collection]?.config;
  const baseFilter = config?.admin?.baseFilter ?? config?.admin?.baseListFilter;
  if (!(config && baseFilter)) {
    return where;
  }
  const base = await baseFilter({
    limit: config.admin.pagination?.defaultLimit,
    page: 0,
    req,
    sort: typeof config.defaultSort === "string" ? config.defaultSort : undefined,
  } as Parameters<typeof baseFilter>[0]);
  const combined = combineWhereConstraints([where, base ?? undefined]);
  return Object.keys(combined).length > 0 ? combined : undefined;
};

const hasDrafts = (req: PayloadRequest, collection: string): boolean =>
  Boolean(req.payload.collections[collection]?.config.versions?.drafts);

const countFiltered = async (
  req: PayloadRequest,
  collection: string,
  where: Where | undefined,
  draft: boolean
): Promise<number> => {
  if (draft) {
    const result = await findAsViewer(req, { collection, where, draft: true, limit: 1, depth: 0 });
    return result.totalDocs;
  }
  const { totalDocs } = await req.payload.count({
    collection,
    where,
    ...asViewer(req),
  } as Parameters<Payload["count"]>[0]);
  return totalDocs;
};

export const countAsViewer = async (
  req: PayloadRequest,
  { collection, where }: { collection: string; where?: Where }
): Promise<number> =>
  countFiltered(
    req,
    collection,
    await listWhere(req, collection, where),
    hasDrafts(req, collection)
  );

export const presetWhere = ({
  collection,
  preset,
}: {
  collection: string;
  preset: string;
}): Where => ({
  and: [
    { title: { equals: preset } },
    { relatedCollection: { equals: collection } },
    { isShared: { equals: true } },
  ],
});

export const queueHref = (
  adminRoute: string,
  collection: string,
  presetId: string | number
): string =>
  `${formatAdminURL({ adminRoute, path: `/collections/${collection}` })}?preset=${encodeURIComponent(String(presetId))}`;

export const resolveQueue = async (
  req: PayloadRequest,
  queue: { collection: string; preset: string }
): Promise<{ presetId: string | number; where?: Where } | undefined> => {
  const { docs } = await findAsViewer(req, {
    collection: PRESETS,
    where: presetWhere(queue),
    sort: "createdAt",
    limit: 1,
    pagination: false,
    depth: 0,
  });
  const preset = docs[0] as { id: string | number; where?: Where | null } | undefined;
  if (!preset) {
    return undefined;
  }
  return {
    presetId: preset.id,
    where: await listWhere(req, queue.collection, preset.where ?? undefined),
  };
};

export const canReadGlobal = async (req: PayloadRequest, slug: string): Promise<boolean> => {
  // With disableErrors a refused or unmatched read gives null; a never-saved readable global gives {}.
  const doc = await req.payload.findGlobal({
    slug,
    depth: 0,
    disableErrors: true,
    ...asViewer(req),
  } as Parameters<Payload["findGlobal"]>[0]);
  return doc !== null && doc !== undefined;
};

export class AggregateLimitError extends Error {
  readonly collection: string;
  readonly maxRows: number;

  constructor(collection: string, maxRows: number) {
    super(`More than ${maxRows} ${collection} documents to aggregate`);
    this.name = "AggregateLimitError";
    this.collection = collection;
    this.maxRows = maxRows;
  }
}

export const isForbidden = (error: unknown) =>
  error instanceof Error && "status" in error && error.status === 403;

export const bucketFor = (days: number): Bucket => (days > 30 ? "week" : "day");

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);

type RangeOptions = Pick<DashboardOptions, "ranges" | "defaultRange">;

export const startRange = (options?: RangeOptions): number => {
  const ranges: readonly number[] = options?.ranges ?? DEFAULT_RANGES;
  const preferred = options?.defaultRange;
  if (preferred !== undefined && ranges.includes(preferred)) {
    return preferred;
  }
  return ranges.includes(DEFAULT_RANGE) ? DEFAULT_RANGE : (ranges[0] ?? DEFAULT_RANGE);
};

export const readRange = (
  req: Pick<PayloadRequest, "query"> & { payload: Pick<Payload, "config"> },
  options?: RangeOptions,
  now: Date = new Date()
): Range => {
  const dashboard = options ?? kitOptions(req.payload.config).dashboard;
  const ranges: readonly number[] = dashboard?.ranges ?? DEFAULT_RANGES;
  const asked = Number(first(req.query?.[RANGE_PARAM]));
  const days = ranges.includes(asked) ? asked : startRange(dashboard);

  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const from = new Date(to.getTime() - days * DAY);
  return { days, from, to, previous: { from: new Date(from.getTime() - days * DAY), to: from } };
};

type Span = { from: Date; to: Date };

const between = (field: string, { from, to }: Span): Where => ({
  [field]: { greater_than_equal: from.toISOString(), less_than: to.toISOString() },
});

const and = (...wheres: (Where | undefined)[]): Where | undefined => {
  const present = wheres.filter((where): where is Where => where !== undefined);
  return present.length > 1 ? combineWhereConstraints(present) : present[0];
};

const spans = ({ from, to }: Span, bucket: Bucket | undefined): Span[] => {
  if (!bucket) {
    return [{ from, to }];
  }
  const step = (bucket === "week" ? 7 : 1) * DAY;
  const length = Math.ceil((to.getTime() - from.getTime()) / step);
  return Array.from({ length }, (_, index) => ({
    from: new Date(from.getTime() + index * step),
    to: new Date(Math.min(to.getTime(), from.getTime() + (index + 1) * step)),
  }));
};

const segments = (path: string) => path.split(".");

const valuesAt = (value: unknown, path: string[]): unknown[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => valuesAt(item, path));
  }
  if (value === null || value === undefined) {
    return [];
  }
  const [head, ...rest] = path;
  if (head === undefined) {
    return [value];
  }
  return typeof value === "object" ? valuesAt((value as Record<string, unknown>)[head], rest) : [];
};

const keyOf = (value: unknown): string => {
  if (value && typeof value === "object") {
    const object = value as { value?: unknown; id?: unknown };
    return String(object.value ?? object.id);
  }
  return String(value);
};

export const selectOf = (paths: (string | undefined)[]): SelectType => {
  const select: Record<string, unknown> = {};
  for (const path of paths) {
    if (!path) {
      continue;
    }
    let node = select;
    const parts = segments(path);
    for (const [index, part] of parts.entries()) {
      if (index === parts.length - 1) {
        node[part] = true;
      } else {
        node[part] = typeof node[part] === "object" ? node[part] : {};
        node = node[part] as Record<string, unknown>;
      }
    }
  }
  return (Object.keys(select).length > 0 ? select : { id: true }) as SelectType;
};

type Entry = { key?: string; value: number };

const sharedDepth = (left: string[], right: string[]) => {
  const limit = Math.min(left.length, right.length) - 1;
  let depth = 0;
  while (depth < limit && left[depth] === right[depth]) {
    depth += 1;
  }
  return depth;
};

const sumOf = (values: unknown[]) =>
  values.reduce<number>((total, item) => total + (Number(item) || 0), 0);

const entriesOf = (
  doc: unknown,
  { groupBy, sum, countBy = "document" }: AggregateArgs
): Entry[] => {
  if (!groupBy) {
    return [{ value: sum ? sumOf(valuesAt(doc, segments(sum))) : 1 }];
  }

  const group = segments(groupBy);
  const summed = sum ? segments(sum) : [];
  const shared = sum ? sharedDepth(group, summed) : 0;
  const entries = valuesAt(doc, group.slice(0, shared)).flatMap((scope): Entry[] => {
    const value = sum ? sumOf(valuesAt(scope, summed.slice(shared))) : 1;
    const keys = valuesAt(scope, group.slice(shared)).map(keyOf);
    return (keys.length > 0 ? keys : [OTHER_GROUP]).map((key) => ({ key, value }));
  });
  if (countBy === "row") {
    return entries;
  }

  const merged = new Map<string, number>();
  for (const { key = OTHER_GROUP, value } of entries) {
    merged.set(key, sum ? (merged.get(key) ?? 0) + value : 1);
  }
  return [...merged].map(([key, value]) => ({ key, value }));
};

const fieldAt = (fields: FlattenedField[], path: string[]): FlattenedField | undefined => {
  const [head, ...rest] = path;
  const field = fields.find((candidate) => candidate.name === head);
  if (!field || rest.length === 0) {
    return field;
  }
  return "flattenedFields" in field ? fieldAt(field.flattenedFields, rest) : undefined;
};

const groupField = (req: PayloadRequest, collection: string, groupBy: string) =>
  fieldAt(req.payload.collections[collection]?.config.flattenedFields ?? [], segments(groupBy));

const optionsOf = (field: FlattenedField | undefined) =>
  field && (field.type === "select" || field.type === "radio")
    ? field.options.map((option) =>
        typeof option === "string" ? { value: option, label: option } : option
      )
    : undefined;

const groupLabels = async (
  req: PayloadRequest,
  collection: string,
  groupBy: string,
  keys: string[]
): Promise<Map<string, string>> => {
  const field = groupField(req, collection, groupBy);
  const options = optionsOf(field);
  if (options) {
    return new Map(
      keys.map((key) => {
        const option = options.find((candidate) => candidate.value === key);
        return [key, option ? getTranslation(option.label as string, req.i18n) : key];
      })
    );
  }

  const related =
    field && (field.type === "relationship" || field.type === "upload")
      ? field.relationTo
      : undefined;
  if (typeof related !== "string") {
    return new Map(keys.map((key) => [key, key]));
  }
  const title = req.payload.collections[related]?.config.admin?.useAsTitle ?? "id";
  try {
    const { docs } = await findAsViewer(req, {
      collection: related,
      where: { id: { in: keys } },
      select: { [title]: true },
      depth: 0,
      limit: keys.length,
      pagination: false,
    });
    return new Map(
      docs.map((doc) => {
        const record = doc as Record<string, unknown>;
        const value = record[title];
        return [
          String(record.id),
          typeof value === "string" && value !== "" ? value : String(record.id),
        ];
      })
    );
  } catch (error) {
    if (isForbidden(error)) {
      return new Map();
    }
    throw error;
  }
};

type Tally = { value: number; previous: number };

const OTHER_LAST = (a: AggregateGroup, b: AggregateGroup) =>
  Number(a.key === OTHER_GROUP) - Number(b.key === OTHER_GROUP) || b.value - a.value;

const finishGroups = async (
  req: PayloadRequest,
  args: AggregateArgs & { groupBy: string },
  tallies: Map<string, Tally>,
  comparing: boolean
): Promise<{ groups: AggregateGroup[]; rename: (key: string) => string }> => {
  const known = [...tallies.keys()].filter((key) => key !== OTHER_GROUP);
  const labels =
    known.length > 0
      ? await groupLabels(req, args.collection, args.groupBy, known)
      : new Map<string, string>();
  const rename = (key: string) => (labels.has(key) ? key : OTHER_GROUP);

  const merged = new Map<string, Tally>();
  for (const [key, tally] of tallies) {
    const target = rename(key);
    const current = merged.get(target) ?? { value: 0, previous: 0 };
    merged.set(target, {
      value: current.value + tally.value,
      previous: current.previous + tally.previous,
    });
  }
  const other = kitText(req.i18n.t, "aggregateOther");
  const groups = [...merged]
    .map(([key, tally]) => ({
      key,
      label: key === OTHER_GROUP ? other : (labels.get(key) ?? key),
      value: tally.value,
      ...(comparing ? { previous: tally.previous } : {}),
    }))
    .sort(OTHER_LAST);
  return { groups, rename };
};

const DISTINCT_LIMIT = 25;

const knownValues = async (
  req: PayloadRequest,
  args: AggregateArgs & { groupBy: string },
  where: Where | undefined
): Promise<string[] | undefined> => {
  const options = optionsOf(groupField(req, args.collection, args.groupBy));
  if (options) {
    return options.map((option) => option.value);
  }
  const { values } = await req.payload.findDistinct({
    collection: args.collection,
    field: args.groupBy,
    where,
    limit: DISTINCT_LIMIT + 1,
    depth: 0,
    ...asViewer(req),
  } as Parameters<Payload["findDistinct"]>[0]);
  const keys = values
    .map((row) => (row as Record<string, unknown>)[args.groupBy])
    .filter((value) => value !== null && value !== undefined)
    .map(keyOf);
  return keys.length > DISTINCT_LIMIT ? undefined : keys;
};

type Query = {
  req: PayloadRequest;
  args: AggregateArgs;
  base: Where | undefined;
  draft: boolean;
  maxRows: number;
  window?: Range & { field: string };
  comparing: boolean;
  bucket?: Bucket;
};

const dayOf = (span: Span) => span.from.toISOString().slice(0, 10);

const countIn = ({ req, args, base, draft, window }: Query, span?: Span, extra?: Where) =>
  countFiltered(
    req,
    args.collection,
    and(base, span && window ? between(window.field, span) : undefined, extra),
    draft
  );

const aggregateByCounts = async (query: Query): Promise<AggregateResult> => {
  const { req, args, window, comparing, bucket, maxRows } = query;
  const { groupBy } = args;
  if (args.sum || (groupBy && (args.countBy === "row" || bucket))) {
    throw new AggregateLimitError(args.collection, maxRows);
  }

  if (groupBy) {
    const keys = await knownValues(
      req,
      { ...args, groupBy },
      and(query.base, window ? between(window.field, window) : undefined)
    );
    if (!keys) {
      throw new AggregateLimitError(args.collection, maxRows);
    }
    const byKey = (span?: Span) =>
      Promise.all([
        ...keys.map((key) => countIn(query, span, { [groupBy]: { equals: key } })),
        countIn(query, span, { [groupBy]: { exists: false } }),
      ]);
    const [total, previousTotal, values, previous] = await Promise.all([
      countIn(query, window),
      comparing ? countIn(query, window?.previous) : undefined,
      byKey(window),
      comparing ? byKey(window?.previous) : undefined,
    ]);
    const tallies = new Map<string, Tally>();
    for (const [index, key] of [...keys, OTHER_GROUP].entries()) {
      const tally = { value: values[index] ?? 0, previous: previous?.[index] ?? 0 };
      if (key !== OTHER_GROUP || tally.value > 0 || tally.previous > 0) {
        tallies.set(key, tally);
      }
    }
    const { groups } = await finishGroups(req, { ...args, groupBy }, tallies, comparing);
    return {
      mode: "counts",
      total,
      ...(previousTotal === undefined ? {} : { previousTotal }),
      groups,
    };
  }

  const current = window ? spans(window, bucket) : [undefined];
  const prior = comparing && window ? spans(window.previous, bucket) : [];
  const [values, previous] = await Promise.all([
    Promise.all(current.map((span) => countIn(query, span))),
    Promise.all(prior.map((span) => countIn(query, span))),
  ]);
  const result: AggregateResult = { mode: "counts", total: sumOf(values) };
  if (comparing) {
    result.previousTotal = sumOf(previous);
  }
  if (bucket && window) {
    result.buckets = spans(window, bucket).map((span, index) => ({
      start: dayOf(span),
      value: values[index] ?? 0,
      ...(comparing ? { previous: previous[index] ?? 0 } : {}),
    }));
  }
  return result;
};

const locate = (candidates: Span[], time: number) =>
  candidates.findIndex(({ from, to }) => time >= from.getTime() && time < to.getTime());

type Slot = { value: number; previous: number; groups: Map<string, number> };

const tallyRows = (docs: unknown[], { args, window, comparing, bucket }: Query) => {
  const current = window ? spans(window, bucket) : [];
  const prior = window && comparing ? spans(window.previous, bucket) : [];
  const slots: Slot[] = current.map(() => ({ value: 0, previous: 0, groups: new Map() }));
  const tallies = new Map<string, Tally>();
  const totals = { value: 0, previous: 0 };

  for (const doc of docs) {
    let period: keyof Tally = "value";
    let index = 0;
    if (window) {
      const time = Date.parse(String(valuesAt(doc, segments(window.field))[0]));
      index = locate(current, time);
      if (index === -1) {
        index = locate(prior, time);
        period = "previous";
      }
      if (index === -1) {
        continue;
      }
    }

    const slot = slots[index];
    for (const { key, value } of entriesOf(doc, args)) {
      totals[period] += value;
      if (slot) {
        slot[period] += value;
      }
      if (key === undefined) {
        continue;
      }
      const tally = tallies.get(key) ?? { value: 0, previous: 0 };
      tallies.set(key, tally);
      tally[period] += value;
      if (period === "value") {
        slot?.groups.set(key, (slot.groups.get(key) ?? 0) + value);
      }
    }
  }
  return { current, slots, tallies, totals };
};

export const aggregate = async (
  req: PayloadRequest,
  args: AggregateArgs
): Promise<AggregateResult> => {
  const { collection, date, range, groupBy, maxRows = MAX_ROWS } = args;
  const window = range && date ? { ...range, field: date } : undefined;
  const query: Query = {
    req,
    args,
    base: await listWhere(req, collection, args.where),
    draft: args.draft ?? hasDrafts(req, collection),
    maxRows,
    window,
    comparing: Boolean(window && args.compare),
    bucket: window ? args.bucket : undefined,
  };

  if (!(args.sum || query.bucket || groupBy)) {
    return aggregateByCounts(query);
  }

  const read = window && {
    from: query.comparing ? window.previous.from : window.from,
    to: window.to,
  };
  const where = and(query.base, read ? between(window.field, read) : undefined);
  if ((await countFiltered(req, collection, where, query.draft)) > maxRows) {
    return aggregateByCounts(query);
  }

  const { docs } = await findAsViewer(req, {
    collection,
    where,
    select: selectOf([date, groupBy, args.sum]),
    depth: 0,
    pagination: false,
    limit: maxRows + 1,
    draft: query.draft,
  });
  // Rows can land between the count and the read.
  if (docs.length > maxRows) {
    return aggregateByCounts(query);
  }

  const { current, slots, tallies, totals } = tallyRows(docs, query);
  const result: AggregateResult = { mode: "rows", total: totals.value };
  if (query.comparing) {
    result.previousTotal = totals.previous;
  }
  const finished = groupBy
    ? await finishGroups(req, { ...args, groupBy }, tallies, query.comparing)
    : undefined;
  if (finished) {
    result.groups = finished.groups;
  }
  if (query.bucket) {
    result.buckets = current.map((span, index): AggregateBucket => {
      const slot = slots[index] ?? { value: 0, previous: 0, groups: new Map<string, number>() };
      const groups: Record<string, number> = {};
      for (const [key, value] of slot.groups) {
        const name = finished?.rename(key) ?? key;
        groups[name] = (groups[name] ?? 0) + value;
      }
      return {
        start: dayOf(span),
        value: slot.value,
        ...(query.comparing ? { previous: slot.previous } : {}),
        ...(groupBy ? { groups } : {}),
      };
    });
  }
  return result;
};
