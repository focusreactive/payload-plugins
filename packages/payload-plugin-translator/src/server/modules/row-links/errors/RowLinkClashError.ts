import { TranslatorError } from "../../../../core/errors/index.js";

export class RowLinkClashError extends TranslatorError {
  readonly mustPropagate = false;
  readonly collection: string;
  readonly field: string;

  constructor(collection: string, field: string, link: string) {
    super(
      `payload-plugin-translator: collection "${collection}" has a field "${field}" inside a row of a ` +
        `localized list. It maps to the same database column as "${link}", the hidden field the plugin ` +
        "adds to every such row to remember which source row it translates. Rename that field."
    );
    this.collection = collection;
    this.field = field;
  }
}
