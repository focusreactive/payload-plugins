import type { RegisterEndpoint } from "../guarded.js";

import type { PlainObject } from "../../shared/plainObject.js";
import type { VeRowOptions, VeRowsField } from "../../shared/protocol.js";
import type { SignedInRequest } from "../fieldEdit/draftField.js";
import type { DraftRead } from "../storedDocument.js";
import type { RowEndpointOptions } from "./rowOperationEndpoint.js";
import type { StoredRows } from "./storedRows.js";

import { VE_ROW_OPTIONS_PATH } from "../../shared/protocol.js";
import { readRowsField } from "../../shared/rowOperation.js";
import { BODY_UNREADABLE, signedInEndpoint } from "../fieldEdit/draftField.js";
import { projectLocaleOf } from "../localeCodesKeyingValues.js";
import { storedDocumentOf } from "../storedDocument.js";
import { referencedBlocksOf } from "./rowOperationEndpoint.js";
import { optionsOf } from "./rowOptions.js";
import { rowsOfTheUser } from "./rowsOfTheUser.js";
import { storedRowsAt } from "./storedRows.js";

type OptionsAnswer = { options: VeRowOptions | null };

const NO_OPTIONS: OptionsAnswer = { options: null };

const idsOf = (rows: readonly PlainObject[]): string[] => rows.map(({ id }) => String(id));

const showsTheRowsOf = (shown: StoredRows | null, held: StoredRows): boolean =>
  shown !== null && JSON.stringify(idsOf(shown.rows)) === JSON.stringify(idsOf(held.rows));

const answerOf = async (
  req: SignedInRequest,
  asked: VeRowsField,
  { rowVisibilityField }: RowEndpointOptions
) => {
  const inProject = projectLocaleOf(req.payload, asked.locale);
  if (!inProject) return BODY_UNREADABLE;
  const { locale: _asked, ...ofTheField } = asked;
  const field: VeRowsField = {
    ...ofTheField,
    ...(inProject.locale !== undefined && { locale: inProject.locale }),
  };
  const document = storedDocumentOf(req.payload, field);
  if (!document) return NO_OPTIONS;
  const find = (stored: unknown) =>
    storedRowsAt(
      document.schemaFields(),
      stored,
      field,
      referencedBlocksOf(req),
      rowVisibilityField ?? null
    );
  const read: DraftRead = { depth: 0, locale: field.locale, user: req.user };
  const shown = find(await document.readAsTheEditor(read));
  if (!shown) return NO_OPTIONS;
  const stored = await document.readAsStored(read);
  const found = find(stored);
  const held = found && (await rowsOfTheUser(found, { data: stored, req }));
  const canUpdate =
    held !== null &&
    held.mayUpdateTheField &&
    showsTheRowsOf(shown, held) &&
    document.drafts() !== null &&
    (await document.mayUpdate(req));
  const answer: OptionsAnswer = { options: held && optionsOf(held, canUpdate, req) };
  return answer;
};

export const rowOptionsEndpoint = (options: RowEndpointOptions): RegisterEndpoint =>
  signedInEndpoint({
    answer: (req, field: VeRowsField) => answerOf(req, field, options),
    path: VE_ROW_OPTIONS_PATH,
    readAsked: readRowsField,
    refusedAnswer: NO_OPTIONS,
  });
