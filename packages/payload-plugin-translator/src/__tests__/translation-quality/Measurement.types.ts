import type { AskModel } from "../../translation-providers/shared/AskModel.provider.js";
import type { Row } from "./Row.types.js";

export type Connect = (apiKey: string, model: string) => Promise<AskModel>;

export type Measurement = {
  rows: Row[];
  savedRepliesText: string;
};
