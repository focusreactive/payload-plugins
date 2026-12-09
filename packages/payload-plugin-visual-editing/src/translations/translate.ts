import { isPlainObject } from "../shared/plainObject.js";
import { en } from "./messages/en.js";
import { fr } from "./messages/fr.js";

export const TRANSLATION_NAMESPACE = "visualEditing";
export const FALLBACK_LANGUAGE = "en";

export type MessageKey = keyof typeof en;
export type Messages = Readonly<Partial<Record<MessageKey, string>>>;
export type Translate = (key: MessageKey, vars?: Readonly<Record<string, string>>) => string;
export type Translations = Readonly<Record<string, Messages>>;
export type InterfaceTranslations = { language: string; messages?: Messages };

const MESSAGE_KEYS = Object.keys(en) as MessageKey[];
const MAX_MESSAGE_LENGTH = 2048;
const MAX_LANGUAGE_LENGTH = 64;

export function messagesOf(value: unknown): Messages | undefined {
  if (!isPlainObject(value)) return undefined;
  const messages: Partial<Record<MessageKey, string>> = {};
  for (const key of MESSAGE_KEYS) {
    const message = value[key];
    if (typeof message === "string" && message.length > 0 && message.length <= MAX_MESSAGE_LENGTH) {
      messages[key] = message;
    }
  }
  return messages;
}

export function interfaceTranslationsOf(value: unknown): InterfaceTranslations | undefined {
  if (!isPlainObject(value)) return undefined;
  const { language, messages } = value;
  if (typeof language !== "string" || !language || language.length > MAX_LANGUAGE_LENGTH) {
    return undefined;
  }
  return { language, messages: messagesOf(messages) };
}

export function bundledMessages(language: string): Messages {
  return language.toLowerCase().split("-")[0] === "fr" ? fr : en;
}

export const createTranslator = (language = FALLBACK_LANGUAGE, messages?: Messages): Translate => {
  const builtIn = bundledMessages(language);
  return (key, vars) => {
    const template = messages?.[key] || builtIn[key] || en[key];
    return vars
      ? template.replace(/\{\{\s*(\w+)\s*\}\}/gu, (match, name: string) => vars[name] ?? match)
      : template;
  };
};

export const translateEnglish = createTranslator();
