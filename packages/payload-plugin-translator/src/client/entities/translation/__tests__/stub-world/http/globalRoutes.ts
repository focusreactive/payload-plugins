import { ServerResponse } from "../../../../../../server/shared/index.js";
import type { RouteHandler } from "../../../../../../server/shared/http/withErrorHandler.js";
import { EnqueueGlobalInputSchema } from "../../../../../../server/features/enqueue-translation/model.js";
import { DismissGlobalStalenessInputSchema } from "../../../../../../server/features/staleness/model.js";
import { GlobalAddressSchema } from "../../../../../../server/shared/validation/index.js";
import { NO_LOCALIZATION } from "../../../../../../server/shared/http/readRefusals.js";
import type {
  CancelGlobalResponse,
  EnqueueGlobalResponse,
} from "../../../../../../types/wire/ActionBodies.js";
import type { DocumentTranslationState } from "../../../../../../types/wire/DocumentTranslationState.js";

import { globalRef } from "../model/index.js";
import { localesOf } from "./localesOf.js";
import type { StubDeps } from "./StubDeps.js";

type GlobalWork = (slug: string, req: Parameters<RouteHandler>[0]) => Promise<Response> | Response;

function onAListedGlobal({ managedGlobals }: StubDeps, work: GlobalWork): RouteHandler {
  return async (req) => {
    const parsed = GlobalAddressSchema.safeParse(req.routeParams);
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);
    const { global } = parsed.data;
    if (!managedGlobals.has(global)) return ServerResponse.notFound("Not found");
    return await work(global, req);
  };
}

export function readGlobalState(deps: StubDeps): RouteHandler {
  return onAListedGlobal(deps, (slug, req) => {
    const locales = localesOf(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    const {
      collection: _collection,
      id: _id,
      ...state
    } = deps.world.documentState(globalRef(slug), locales);
    const body: DocumentTranslationState = { global: slug, ...state };
    return ServerResponse.success(body);
  });
}

export function enqueueGlobal(deps: StubDeps): RouteHandler {
  return onAListedGlobal(deps, async (slug, req) => {
    const parsed = EnqueueGlobalInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);
    const locales = localesOf(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    const asked = parsed.data.target_lng;
    const targets = (typeof asked === "string" ? [asked] : asked).filter((locale) =>
      locales.targets.includes(locale)
    );
    if (targets.length === 0) return ServerResponse.badRequest("No valid target locales");

    const { queued, busy } = deps.world.enqueue(
      globalRef(slug).collection,
      [globalRef(slug).id],
      targets,
      locales
    );
    const body: EnqueueGlobalResponse = {
      success: true,
      queued,
      ...(busy.length > 0 ? { busy: true } : {}),
    };
    return ServerResponse.success(body);
  });
}

export function cancelGlobal(deps: StubDeps): RouteHandler {
  return onAListedGlobal(deps, (slug) => {
    deps.world.cancel([globalRef(slug)]);
    const body: CancelGlobalResponse = { refused: false };
    return ServerResponse.success(body);
  });
}

export function runGlobalNow(deps: StubDeps): RouteHandler {
  return onAListedGlobal(deps, (slug) => {
    const outcome = deps.world.runNow(globalRef(slug));
    if (outcome === "unknown") return ServerResponse.notFound("No run found for this document");
    if (outcome === "already-running") {
      return ServerResponse.tooManyRequests("Translation task is already in progress");
    }
    return ServerResponse.noContent();
  });
}

export function dismissGlobalStaleness(deps: StubDeps): RouteHandler {
  return onAListedGlobal(deps, async (slug, req) => {
    const parsed = DismissGlobalStalenessInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);
    const locales = localesOf(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    deps.world.dismiss(globalRef(slug), parsed.data.target_lng, locales);
    return ServerResponse.success({ success: true });
  });
}
