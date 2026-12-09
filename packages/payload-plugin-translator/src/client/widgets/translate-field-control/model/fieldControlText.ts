import type { LocaleCode } from "../../../../types/wire/primitives.js";

export function directionText(original: LocaleCode, target: LocaleCode): string {
  return `${original.toUpperCase()} → ${target.toUpperCase()}`;
}

export function translateName(field: string, original: string, target: string): string {
  return `Translate ${field} from ${original} into ${target}`;
}

export function translatingName(field: string, target: string): string {
  return `Translating ${field} into ${target}`;
}

export function undoName(field: string): string {
  return `Undo translation of ${field}`;
}

export function againName(field: string, original: string): string {
  return `Translate ${field} again from ${original}`;
}
