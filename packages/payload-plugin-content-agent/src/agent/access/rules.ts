import type { PayloadRequest } from "payload";
import { isRecord } from "../../borders.js";
import type { DocId } from "../../borders.js";
import type { AccessEntity, AccessOperation, FieldRule } from "./entities.js";
import { requestFor } from "./personRequest.js";
import type { Requester } from "./personRequest.js";

/** "some": the rule limits the operation to some documents, or needs the document to decide. */
export type Verdict = "all" | "some" | "none";

export interface Ruling {
  verdict: Verdict;
  /** The rule says no without a look at the request: no person may do it. */
  forNobody: boolean;
}

export type Rulings = Record<AccessOperation, Ruling>;

type Rule = (args: Record<string, unknown>) => unknown;

const ruleOf = ({ config }: AccessEntity, operation: AccessOperation): Rule | undefined => {
  const rule: unknown = (config.access as Record<string, unknown> | undefined)?.[operation];

  return typeof rule === "function" ? (rule as Rule) : undefined;
};

export async function runRule(
  entity: AccessEntity,
  operation: AccessOperation,
  args: { req: PayloadRequest; id?: DocId; data?: unknown }
): Promise<unknown> {
  const rule = ruleOf(entity, operation);

  // Without a rule Payload has the same default: a person who is logged in.
  return rule ? rule(args) : !!args.req.user;
}

interface Asked {
  result: unknown;
  /** The rule read an argument that is not known yet, such as the document. */
  needsMore: boolean;
  readRequest: boolean;
  readLocale: boolean;
}

const reported = new WeakSet<Rule>();

function reportRule(rule: Rule, err: unknown): void {
  if (reported.has(rule)) return;
  reported.add(rule);
  console.warn(
    "[Content Agent] An access rule of the site failed, so what it guards stays closed until the rule has a document:",
    err instanceof Error ? err.message : err
  );
}

const UNKNOWN_ARGS = ["id", "data", "doc", "siblingData", "blockData"];

/** Asks a rule before a document is known, and notes what the rule looked at. */
async function ask(rule: Rule, req: PayloadRequest): Promise<Asked> {
  const seen = { needsMore: false, readRequest: false, readLocale: false };
  let { locale } = req;
  const ownReq = Object.defineProperty({ ...req }, "locale", {
    enumerable: true,
    get: () => {
      seen.readLocale = true;

      return locale;
    },
    // Payload sets it when the rule passes its request on to a query.
    set: (next: typeof locale) => {
      locale = next;
    },
  });
  const args = Object.defineProperty({}, "req", {
    enumerable: true,
    get: () => {
      seen.readRequest = true;

      return ownReq;
    },
  });

  for (const name of UNKNOWN_ARGS)
    Object.defineProperty(args, name, {
      enumerable: true,
      get: () => {
        seen.needsMore = true;

        return undefined;
      },
    });

  try {
    return { result: await rule(args), ...seen };
  } catch (err) {
    // A rule can fail because it needs the document. Payload asks it again with the document.
    if (!seen.needsMore) reportRule(rule, err);

    return { result: false, ...seen, needsMore: true };
  }
}

/** Their own account: a common rule opens it by its id and closes every other one. */
const readsOwnAccount = async (
  entity: AccessEntity,
  { user }: Requester,
  req: PayloadRequest
): Promise<boolean> => {
  if (!entity.target.collection || entity.target.collection !== user.collection) return false;

  try {
    return !!(await runRule(entity, "read", { req, id: user.id }));
  } catch {
    return false;
  }
};

export interface RuleContext {
  person: Requester;
  /** The request of the person in the default locale. */
  req: PayloadRequest;
}

const localeCodes = ({ payload }: Requester): string[] => {
  const { localization } = payload.config;

  return localization ? localization.localeCodes : [];
};

const askOtherLocales = (rule: Rule, { person, req }: RuleContext): Promise<Asked[]> =>
  Promise.all(
    localeCodes(person)
      .filter((code) => code !== req.locale)
      .map(async (code) => ask(rule, await requestFor(person, code)))
  );

const settled = (verdict: Verdict, forNobody = false): Ruling => ({ verdict, forNobody });

async function rulingOf(
  entity: AccessEntity,
  operation: AccessOperation,
  { person, req }: RuleContext
): Promise<Ruling> {
  if (operation === "create" && entity.target.global) return settled("none", true);
  const rule = ruleOf(entity, operation);

  if (!rule) return settled(req.user ? "all" : "none");

  const verdictOf = async (asked: Asked): Promise<Verdict> => {
    if (asked.result) return isRecord(asked.result) && operation !== "create" ? "some" : "all";
    if (!asked.needsMore) return "none";

    // The list of a closed collection stays closed, also when the rule looks at the id.
    return operation !== "read" || (await readsOwnAccount(entity, person, req)) ? "some" : "none";
  };

  const first = await ask(rule, req);
  const verdict = await verdictOf(first);

  if (!first.readLocale) return settled(verdict, verdict === "none" && !first.readRequest);
  // A rule can close one language and open another one.
  const others = await Promise.all((await askOtherLocales(rule, { person, req })).map(verdictOf));

  return settled(others.every((other) => other === verdict) ? verdict : "some");
}

export async function rulingsOf(entity: AccessEntity, context: RuleContext): Promise<Rulings> {
  const [read, create, update] = await Promise.all([
    rulingOf(entity, "read", context),
    rulingOf(entity, "create", context),
    rulingOf(entity, "update", context),
  ]);

  return { read, create, update };
}

/** For whom a rule closes a field: a rule that never looks at the request does it for everybody. */
export type Closed = "person" | "everybody" | null;

/** Whether a field rule closes its field to the person in every document and every locale. */
export function closedFieldRules({
  person,
  req,
}: RuleContext): (rule: FieldRule) => Promise<Closed> {
  const answers = new Map<FieldRule, Promise<Closed>>();

  return (rule) => {
    const known = answers.get(rule);

    if (known) return known;
    const answer = (async (): Promise<Closed> => {
      const isClosed = ({ result, needsMore }: Asked) => !result && !needsMore;
      const first = await ask(rule, req);

      if (!isClosed(first)) return null;
      if (!first.readRequest) return "everybody";
      const others = first.readLocale ? await askOtherLocales(rule, { person, req }) : [];

      return others.every(isClosed) ? "person" : null;
    })();

    answers.set(rule, answer);

    return answer;
  };
}
