import type { DocId } from "../../borders.js";
import type { SchemaContext } from "../../types.js";
import type { AccessOperation, AccessTarget } from "./entities.js";
import type { Verdict } from "./rules.js";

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

/** What the model is told about the limits of the person. Empty without limits. */
export function limitsNote(
  schema: SchemaContext,
  verdict: (operation: AccessOperation, target: AccessTarget) => Verdict,
  hidesTargets: boolean
): string {
  const targets = targetsOf(schema);
  const named = (operation: AccessOperation, wanted: Verdict, among = targets) =>
    among.filter((target) => verdict(operation, target) === wanted).map(slugOf);
  const collections = targets.filter((target) => target.collection);
  const lines = [
    ["May not update", named("update", "none")],
    ["May not create documents in", named("create", "none", collections)],
    ["May read only some documents of", named("read", "some")],
    ["May update only some documents of", named("update", "some")],
  ].flatMap(([label, slugs]) =>
    slugs.length ? [`- ${String(label)}: ${list(slugs as string[])}`] : []
  );

  if (!lines.length && !hidesTargets) return "";

  return [
    "\n# What This Person May Do",
    "You act with the CMS role of the person in this chat, and the tools refuse what that role does not allow.",
    ...(hidesTargets
      ? [
          "The schema holds only the collections and globals this person may read. When they ask for one that is not in it, say that their role gives no access to it or that the site has none of that name, and name what they can access.",
        ]
      : []),
    ...lines,
    "Do not start work that these limits exclude: say that their role does not allow it and what they can do instead. An administrator of the site changes a role.",
  ].join("\n");
}

const NEXT_STEP =
  "Do not try another tool for it. Tell the person that their role in the CMS does not allow it, and what they can access.";

type Allows = (operation: AccessOperation, target: AccessTarget) => boolean;

function openTargets(schema: SchemaContext, allows: Allows, operation: AccessOperation): string {
  const allowed = targetsOf(schema).filter((target) => allows(operation, target));
  const collections = allowed.filter((target) => target.collection).map(slugOf);
  const globals = allowed.filter((target) => target.global).map(slugOf);

  return `They may ${VERBS[operation]}: ${list(collections)}${globals.length ? `; globals: ${list(globals)}` : ""}.`;
}

export interface Refusals {
  target: (operation: AccessOperation, target: AccessTarget) => string;
  document: (target: AccessTarget, id: DocId | undefined) => string;
  fields: (target: AccessTarget, denied: string[]) => string;
}

export const refusalTexts = (schema: SchemaContext, allows: Allows): Refusals => ({
  target: (operation, target) =>
    `${operation === "read" ? "Not read" : "Nothing was written"}: the person in this chat may not ${VERBS[operation]} ${labelOf(target)}. ${NEXT_STEP} ${openTargets(schema, allows, operation)}`,
  document: (target, id) =>
    `Nothing was written: the person in this chat may not update ${id === undefined ? "" : `document ${JSON.stringify(String(id))} of `}${labelOf(target)}. Their role allows only some of its documents, or the document does not exist. ${NEXT_STEP} ${openTargets(schema, allows, "update")}`,
  fields: (target, denied) =>
    `Nothing was written: the person in this chat may not set ${denied.map((path) => `"${path}"`).join(", ")} in ${labelOf(target)}. Send the change without ${denied.length === 1 ? "this field" : "these fields"}, and tell the person which part their role in the CMS does not allow.`,
});
