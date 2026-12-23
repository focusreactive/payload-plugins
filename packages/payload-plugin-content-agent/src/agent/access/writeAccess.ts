import type { DocId } from "../../borders.js";
import type { AccessEntity, AccessTarget } from "./entities.js";
import { requestFor, storedId } from "./personRequest.js";
import type { Requester } from "./personRequest.js";
import type { Refusals } from "./texts.js";
import type { FittedWrite, UserAccess } from "./userAccess.js";
import { documentKey, holdsPath, noteDocument, writeCall } from "./writeCall.js";
import { closedByRule, fitWrite } from "./writeRules.js";
import type { WriteFit, WriteOf, WriteOperation } from "./writeRules.js";

interface WriteAccessContext {
  person: Requester;
  entityOf: (target: AccessTarget) => AccessEntity | undefined;
  allows: UserAccess["allows"];
  refusals: Refusals;
  defaultLocale: string | undefined;
}

type Fitted = FittedWrite | { refused: string };

/** What becomes of a write whose data went through the field rules. */
function decide(
  operation: WriteOperation,
  target: AccessTarget,
  { data, hidden, kept, changes, ...found }: WriteFit,
  refusals: Refusals
): Fitted {
  const call = writeCall();
  // Outside a tool of the agent the model called the tool of the site with its own data.
  const byModel = (path: string) => !call || holdsPath(call.modelData, path);
  // The agent adds the status itself, and Payload keeps the draft a draft without it.
  const closed = found.closed.filter((path) => path !== "_status");
  const isEmpty = operation === "update" && !changes;
  const unseen = isEmpty ? [...hidden, ...kept] : hidden;

  if (hidden.some(byModel) || (isEmpty && unseen.length))
    return { refused: refusals.hidden(target, unseen) };
  // A required field stays in the data of a new document, where Payload sets its own value.
  const mayStay = (path: string) => operation === "create" && path in data;

  if ((isEmpty && closed.length) || closed.some((path) => byModel(path) && !mayStay(path)))
    return { refused: refusals.fields(target, closed) };
  const leftOut = [...closed, ...hidden];

  for (const path of leftOut) call?.leftOut.add(path);

  return { data, leftOut };
}

/** The part of the access of a person that is about one write. */
export function writeAccess({
  person,
  entityOf,
  allows,
  refusals,
  defaultLocale,
}: WriteAccessContext): Pick<
  UserAccess,
  "writeRefusal" | "fitWrite" | "needsRowIds" | "noteSaved"
> {
  const withStoredId = <Of extends { id?: DocId }>(target: AccessTarget, of: Of): Of => ({
    ...of,
    id: storedId(person.payload, target.collection, of.id),
  });
  const keyOfWrite = (target: AccessTarget, { id, locale }: WriteOf) =>
    documentKey(target, id, locale ?? defaultLocale);

  return {
    writeRefusal: async (operation, target, given) => {
      const entity = entityOf(target);
      const write = withStoredId(target, given);

      if (!entity || !allows(operation, target)) return refusals.target(operation, target);
      const req = await requestFor(person, write.locale);
      const closed = await closedByRule(person, { entity, operation, req }, write);

      return closed ? refusals.write(operation, target, write.id) : null;
    },
    fitWrite: async (operation, target, given) => {
      const entity = entityOf(target);
      const write = withStoredId(target, given);

      if (!entity || !allows(operation, target))
        return { refused: refusals.target(operation, target) };
      const hasRules =
        operation === "create" ? entity.createRules : entity.updateRules || entity.readRules;

      if (!hasRules) return { data: write.data, leftOut: [] };
      const req = await requestFor(person, write.locale);
      const fit = await fitWrite(person, { entity, operation, req }, write);

      if (fit.full) noteDocument(keyOfWrite(target, write), { full: fit.full });

      return decide(operation, target, fit, refusals);
    },
    needsRowIds: (target) => entityOf(target)?.updateRules ?? false,
    noteSaved: (target, write, saved) => noteDocument(keyOfWrite(target, write), { saved }),
  };
}
