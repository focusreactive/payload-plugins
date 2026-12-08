import type { StaticLabel } from "payload";

export type LabelledField = { name: string; label?: StaticLabel | false };

export type EditorLanguage = { language: string; fallbackLanguage: string };
