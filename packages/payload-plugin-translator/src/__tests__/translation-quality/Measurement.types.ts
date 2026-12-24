import type { AskModel } from "../../translation-providers/shared/AskModel.provider";
import type { Row } from "./Row.types";

export type Connect = (apiKey: string, model: string) => Promise<AskModel>;

export type Measurement = {
  rows: Row[];
  savedRepliesText: string;
};
