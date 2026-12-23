import type { FieldState } from "payload";

export function getParentPath(path: string): string {
  const parts = path.split(".");
  parts.pop();
  return parts.join(".");
}

export function getPresetTypeFromPath(parentPath: string, validTypes: string[]) {
  const last = parentPath.split(".").pop();
  if (last && validTypes.includes(last)) return last;
  return null;
}

function isLexicalState(obj: Record<string, unknown>) {
  const root = obj.root;
  return (
    typeof root === "object" && root !== null && (root as Record<string, unknown>).type === "root"
  );
}

const ROW_ID_KEY = "id";

const PROTOTYPE_KEY = "__proto__";
const ROW_ID_BYTES = 12;

const newRowId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(ROW_ID_BYTES)), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const lostItsRowId = (row: unknown, cleaned: unknown): cleaned is Record<string, unknown> =>
  isRecord(row) && isRecord(cleaned) && ROW_ID_KEY in row && !(ROW_ID_KEY in cleaned);

const withNewRowIds = (value: unknown, cleaned: unknown): unknown => {
  if (Array.isArray(value) && Array.isArray(cleaned)) {
    return cleaned.map((cleanedRow, index) => {
      const row = withNewRowIds(value[index], cleanedRow);
      return lostItsRowId(value[index], row) ? { ...row, [ROW_ID_KEY]: newRowId() } : row;
    });
  }
  if (!isRecord(value) || !isRecord(cleaned) || isLexicalState(value)) return cleaned;
  return Object.fromEntries(
    Object.entries(cleaned).map(([key, nested]) => [key, withNewRowIds(value[key], nested)])
  );
};

export function cleanPresetData(obj: unknown, excludeKeys: Set<string>): unknown {
  if (obj === null || typeof obj !== "object") return obj;

  if (Array.isArray(obj)) {
    return obj.map((item) => cleanPresetData(item, excludeKeys));
  }

  const record = obj as Record<string, unknown>;

  if (isLexicalState(record)) {
    return obj;
  }

  return Object.fromEntries(
    Object.entries(record)
      .filter(([key]) => key !== PROTOTYPE_KEY && !excludeKeys.has(key))
      .map(([key, value]) => [key, cleanPresetData(value, excludeKeys)])
  );
}

export function buildSubFieldStateFromPreset(
  presetBlockItem: Record<string, unknown>,
  excludeKeys: string[]
): Record<string, FieldState> {
  const excludeSet = new Set(excludeKeys);
  const subFieldState: Record<string, FieldState> = {};

  for (const [key, value] of Object.entries(presetBlockItem)) {
    if (excludeSet.has(key)) continue;
    const cleaned = withNewRowIds(value, cleanPresetData(value, excludeSet));
    subFieldState[key] = {
      value: cleaned,
      initialValue: cleaned,
      valid: true,
      passesCondition: true,
    };
  }

  return subFieldState;
}
