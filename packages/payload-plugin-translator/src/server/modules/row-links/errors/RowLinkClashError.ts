import { TranslatorError } from "../../../../core/errors/index.js";

type ClashingDocument = { kind: "collection" | "global"; slug: string };

export class RowLinkClashError extends TranslatorError {
  readonly mustPropagate = false;
  readonly kind: ClashingDocument["kind"];
  readonly slug: string;
  readonly field: string;

  constructor(document: ClashingDocument, field: string, link: string) {
    super(
      `payload-plugin-translator: ${document.kind} "${document.slug}" has a field "${field}" inside a row of a ` +
        `localized list. It maps to the same database column as "${link}", the hidden field the plugin ` +
        "adds to every such row to remember which source row it translates. Rename that field."
    );
    this.kind = document.kind;
    this.slug = document.slug;
    this.field = field;
  }
}
