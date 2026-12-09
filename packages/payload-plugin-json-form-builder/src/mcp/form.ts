import { GuardError } from "@focus-reactive/payload-plugin-guard";
import { faults, schemaErrors } from "../field/checks.js";
import { isObject, isTyped, type TypedRoot } from "../field/typedJson.js";

export const MAX_FORM_NODES = 2000;
export const MAX_FORM_DEPTH = 16;
export const MAX_FORM_CHARS = 400_000;
const MAX_REPORTED = 50;

const malformed = () =>
  new GuardError(
    400,
    "The form must be a list of nodes: objects with a type, nested in fields or rows"
  );

const countNodes = (nodes: unknown, depth: number, seen: { nodes: number }): void => {
  if (!Array.isArray(nodes) || depth > MAX_FORM_DEPTH) throw malformed();
  for (const node of nodes) {
    seen.nodes += 1;
    if (!isObject(node) || seen.nodes > MAX_FORM_NODES) throw malformed();
    if (node.fields !== undefined) countNodes(node.fields, depth + 1, seen);
    if (node.rows !== undefined) {
      if (!Array.isArray(node.rows)) throw malformed();
      for (const row of node.rows) countNodes(row, depth + 1, seen);
    }
  }
};

export const parseFormInput = (raw: unknown): { form: TypedRoot } => {
  const { form } = (raw ?? {}) as { form?: unknown };
  if (JSON.stringify(form ?? null).length > MAX_FORM_CHARS) throw malformed();
  countNodes(form, 0, { nodes: 0 });
  if (!isTyped(form)) throw malformed();
  return { form };
};

export const validateForm = ({ form }: { form: TypedRoot }) => {
  const structure = schemaErrors(form);
  const values = faults(form).map((fault) => `${fault.path.join(" → ")}: ${fault.message}`);
  return {
    valid: structure.length === 0 && values.length === 0,
    structureErrors: structure.slice(0, MAX_REPORTED),
    valueProblems: values.slice(0, MAX_REPORTED),
  };
};
