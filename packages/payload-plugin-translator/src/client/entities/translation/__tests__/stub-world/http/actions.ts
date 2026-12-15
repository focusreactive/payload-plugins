import { ServerResponse } from "../../../../../../server/shared/index.js";
import type { RouteHandler } from "../../../../../../server/shared/http/withErrorHandler.js";
import {
  EnqueueDocumentInputSchema,
  EnqueueListInputSchema,
} from "../../../../../../server/features/enqueue-translation/model.js";
import { CancelInputSchema } from "../../../../../../server/features/cancel/model.js";
import { CollectionAddressSchema } from "../../../../../../server/shared/validation/index.js";
import { DismissStalenessInputSchema } from "../../../../../../server/features/staleness/model.js";
import { CollectionRetryInputSchema } from "../../../../../../server/features/retry-translation/model.js";
import type { EnqueueResponse } from "../../../../../../types/wire/ActionBodies.js";
import type { LocaleCode } from "../../../../../../types/wire/primitives.js";

import { localesOf } from "./localesOf.js";
import { NOT_MANAGED, NO_LOCALIZATION } from "../../../../../../server/shared/http/readRefusals.js";
import type { StubDeps } from "./StubDeps.js";

const asked = (target: LocaleCode | LocaleCode[]): LocaleCode[] =>
  typeof target === "string" ? [target] : target;

function queueing(
  schema: typeof EnqueueDocumentInputSchema | typeof EnqueueListInputSchema,
  { world, managed }: StubDeps
): RouteHandler {
  return async (req) => {
    const parsed = schema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_slug, collection_id, target_lng } = parsed.data;
    if (!managed.has(collection_slug)) return ServerResponse.badRequest(NOT_MANAGED);
    const locales = localesOf(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);
    const source_lng = locales.source;

    const targets = [...new Set(asked(target_lng))].filter(
      (locale) => locale !== source_lng && locales.targets.includes(locale)
    );
    if (targets.length === 0) {
      return ServerResponse.badRequest(
        "No valid target locales to translate into (all requested locales were the source or unknown)"
      );
    }

    const { queued, refused, busy, assignments } = world.enqueue(
      collection_slug,
      collection_id,
      targets,
      locales
    );
    const body: EnqueueResponse = {
      success: true,
      queued,
      ...(refused.length > 0 ? { refused } : {}),
      ...(busy.length > 0 ? { busy } : {}),
      assignments,
    };
    return ServerResponse.success(body);
  };
}

export const enqueue = (deps: StubDeps): RouteHandler => queueing(EnqueueDocumentInputSchema, deps);

export const enqueueList = (deps: StubDeps): RouteHandler => queueing(EnqueueListInputSchema, deps);

export function cancel({ world, managed }: StubDeps): RouteHandler {
  return async (req) => {
    const parsed = CancelInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_slug, collection_id, select_all } = parsed.data;
    if (!managed.has(collection_slug)) return ServerResponse.badRequest(NOT_MANAGED);

    if (select_all === true) {
      world.cancelCollection(collection_slug);
      return ServerResponse.success({ refused: [] });
    }
    const refused = world.cancel(collection_id.map((id) => ({ collection: collection_slug, id })));
    return ServerResponse.success({ refused });
  };
}

export function retryCollection({ world, managed }: StubDeps): RouteHandler {
  return async (req) => {
    const parsed = CollectionRetryInputSchema.safeParse(req.routeParams);
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_slug } = parsed.data;
    if (!managed.has(collection_slug)) return ServerResponse.badRequest(NOT_MANAGED);

    return ServerResponse.success(world.retryFailed(collection_slug));
  };
}

export function runNow({ world, managed }: StubDeps): RouteHandler {
  return async (req) => {
    const parsed = CollectionAddressSchema.safeParse(req.routeParams);
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection: collection_slug, id: collection_id } = parsed.data;
    if (!managed.has(collection_slug)) return ServerResponse.badRequest(NOT_MANAGED);

    const outcome = world.runNow({ collection: collection_slug, id: collection_id });
    if (outcome === "unknown") return ServerResponse.notFound("No run found for this document");
    if (outcome === "refused") return ServerResponse.forbidden();
    if (outcome === "already-running") {
      return ServerResponse.tooManyRequests("Translation task is already in progress");
    }
    return ServerResponse.noContent();
  };
}

export function dismissStaleness({ world, managed }: StubDeps): RouteHandler {
  return async (req) => {
    const parsed = DismissStalenessInputSchema.safeParse(await req.json?.());
    if (parsed.error) return ServerResponse.validationError(parsed.error.issues);

    const { collection_slug, collection_id, target_lng } = parsed.data;
    if (!managed.has(collection_slug)) return ServerResponse.badRequest(NOT_MANAGED);
    const locales = localesOf(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    world.dismiss({ collection: collection_slug, id: collection_id }, target_lng, locales);
    return ServerResponse.success({ success: true });
  };
}
