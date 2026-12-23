import type { DocId } from "../../borders.js";
import type { SchemaContext } from "../../types.js";
import type { AccessOperation, AccessTarget } from "./entities.js";
import type { Ruling, Verdict } from "./rules.js";

const MAX_LISTED = 40;

const list = (slugs: string[]): string =>
  slugs.length > MAX_LISTED
    ? `${slugs.slice(0, MAX_LISTED).join(", ")} and ${slugs.length - MAX_LISTED} more`
    : slugs.join(", ") || "none";

export const keyOf = ({ collection, global }: AccessTarget): string =>
  global ? `global:${global}` : `collection:${collection ?? ""}`;

const labelOf = ({ collection, global }: AccessTarget): string =>
  global ? `global "${global}"` : `collection "${collection}"`;

const VERBS: Record<AccessOperation, string> = {
  read: "read",
  create: "create documents in",
  update: "update",
};

export const targetsOf = (schema: SchemaContext): AccessTarget[] => [
  ...schema.collections.map(({ slug }) => ({ collection: slug })),
  ...schema.globals.map(({ slug }) => ({ global: slug })),
];

const slugOf = ({ collection, global }: AccessTarget): string => global ?? collection ?? "";

type RulingOf = (operation: AccessOperation, target: AccessTarget) => Ruling;

/**
 * What the model is told about the limits of the person. Empty without limits. What the site closes
 * for everybody is no limit of the person: an admin gets no note for it.
 */
export function limitsNote(
  schema: SchemaContext,
  rulingOf: RulingOf,
  hidesTargets: boolean
): string {
  const targets = targetsOf(schema);
  const named = (operation: AccessOperation, wanted: Verdict, among = targets) =>
    among
      .filter((target) => {
        const { verdict, forNobody } = rulingOf(operation, target);

        return verdict === wanted && !forNobody;
      })
      .map(slugOf);
  const collections = targets.filter((target) => target.collection);
  const limits: Array<[string, string[]]> = [
    ["May not update", named("update", "none")],
    ["May not create documents in", named("create", "none", collections)],
    ["May read only some documents of", named("read", "some")],
    ["May update only some documents of", named("update", "some")],
  ];
  const lines = limits.flatMap(([label, slugs]) =>
    slugs.length ? [`- ${label}: ${list(slugs)}`] : []
  );

  if (!lines.length && !hidesTargets) return "";

  return [
    "\n# What This Person May Do",
    "You act as the person in this chat, and the CMS refuses what its access rules do not allow them.",
    ...(hidesTargets
      ? [
          "The schema holds only the collections and globals this person may read. When they ask for one that is not in it, say that they have no access to it or that the site has none of that name, and name what they can access.",
        ]
      : []),
    ...lines,
    "Do not start work that these limits exclude: say that the access rules of the site do not allow it to them, and name the collections where they can do it.",
  ].join("\n");
}

const NEXT_STEP =
  "Do not try another tool for it. Tell the person that the access rules of the site do not allow it (the MCP API key is not the reason), and what they can access.";

const WRITTEN: Record<AccessOperation, string> = {
  read: "Not read",
  create: "Nothing was written",
  update: "Nothing was written",
};

function openTargets(
  schema: SchemaContext,
  rulingOf: RulingOf,
  operation: AccessOperation
): string {
  const slugs = (among: AccessTarget[], wanted: Verdict) =>
    among.filter((target) => rulingOf(operation, target).verdict === wanted).map(slugOf);
  const targets = targetsOf(schema);
  const collections = targets.filter((target) => target.collection);
  const globals = targets.filter((target) => target.global);
  const some = slugs(targets, "some");
  const openGlobals = slugs(globals, "all");

  return [
    `They may ${VERBS[operation]}: ${list(slugs(collections, "all"))}`,
    ...(openGlobals.length ? [`globals: ${list(openGlobals)}`] : []),
    ...(some.length ? [`only some documents, by the rules of the site: ${list(some)}`] : []),
  ].join("; ");
}

const quoted = (paths: string[]): string => paths.map((path) => `"${path}"`).join(", ");

const thisField = ({ length }: string[]): string => (length === 1 ? "this field" : "these fields");

export interface Refusals {
  target: (operation: AccessOperation, target: AccessTarget) => string;
  write: (operation: AccessOperation, target: AccessTarget, id: DocId | undefined) => string;
  fields: (target: AccessTarget, closed: string[]) => string;
  hidden: (target: AccessTarget, hidden: string[]) => string;
}

export const refusalTexts = (schema: SchemaContext, rulingOf: RulingOf): Refusals => {
  const open = (operation: AccessOperation) => `${openTargets(schema, rulingOf, operation)}.`;

  return {
    target: (operation, target) =>
      rulingOf(operation, target).forNobody
        ? `${WRITTEN[operation]}: the site lets nobody ${VERBS[operation]} ${labelOf(target)}, whoever asks. ${NEXT_STEP}`
        : `${WRITTEN[operation]}: the person in this chat may not ${VERBS[operation]} ${labelOf(target)}. ${NEXT_STEP} ${open(operation)}`,
    write: (operation, target, id) =>
      operation === "create"
        ? `Nothing was written: the access rules of the site do not let the person in this chat create this document in ${labelOf(target)}. The rule depends on the values of the document. Tell the person so.`
        : `Nothing was written: the person in this chat may not update ${id === undefined ? "" : `document ${JSON.stringify(String(id))} of `}${labelOf(target)}. The access rules of the site open only some of its documents to them, or the document does not exist. ${NEXT_STEP} ${open("update")}`,
    fields: (target, closed) =>
      `Nothing was written: the person in this chat may not set ${quoted(closed)} in ${labelOf(target)}. Send the change without ${thisField(closed)}. In a row of an array send ${thisField(closed)} with the value that the row has now, when the read shows one. Tell the person which part the access rules of the site do not allow.`,
    hidden: (target, hidden) =>
      `Nothing was written: ${quoted(hidden)} in ${labelOf(target)} ${hidden.length === 1 ? "holds a value" : "hold values"} that the person in this chat may not see, and a new value would replace it. Send the change without ${thisField(hidden)}, and tell the person that ${thisField(hidden)} ${hidden.length === 1 ? "is" : "are"} hidden from them.`,
  };
};

/** What a tool adds to its answer when the rules took a part of its own data out of the write. */
export const leftOutNote = (paths: string[]): string =>
  `The access rules of the site do not let the person in this chat set ${quoted(paths)}, so ${thisField(paths)} kept the value from before, or in a new document the value that the CMS gives. The rest was saved. Tell the person.`;
