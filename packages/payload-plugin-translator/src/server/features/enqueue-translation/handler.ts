import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, demand } from "../../shared/index.js";
import type { TranslatorAccess, TranslatorGuard } from "../../shared/index.js";
import { asRequester } from "../../shared/payload/RequestScope.shapes.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { extractLocaleCodes } from "../../modules/auto-translate/index.js";
import type { LocalizationLike } from "../../modules/auto-translate/index.js";
import { allTranslatableIds, requireTranslatable } from "../_lib/collection-utils.js";

import { Locales } from "../../../core/domain/locales/index.js";

import { toAssignmentOutputs } from "./model.js";
import type { EnqueueInput } from "./model.js";

export type EnqueueDeps = {
  access: TranslatorAccess;
  taskRunnerFactory: TaskRunnerFactory;
  maxDocumentsPerRequest: number;
  guard: TranslatorGuard;
};

export class EnqueueTranslationHandler {
  constructor(private readonly deps: EnqueueDeps) {}

  handle = async ({ input, req, caller, principal }: PanelHandlerArgs<EnqueueInput>) => {
    const {
      source_lng,
      target_lng,
      collection_slug,
      collection_id,
      select_all,
      strategy,
      publish_on_translation,
    } = input;
    const { access, maxDocumentsPerRequest } = this.deps;

    const collectionSlug = collectionOf(this.deps.guard, collection_slug);
    await demand(access.translate, req);
    if (select_all || collection_id.length > 1) await demand(access.translateInBulk, req);
    if (publish_on_translation) await demand(access.publish, req);

    const knownLocales = extractLocaleCodes(
      req.payload.config?.localization as LocalizationLike | undefined
    );
    if (!knownLocales) {
      throw new GuardError(400, "Localization is not enabled; there is nothing to translate into");
    }
    if (!knownLocales.has(source_lng)) {
      throw new GuardError(400, "The source locale is not one of this project's locales");
    }

    const { targets, droppedUnknown } = Locales.resolveTargets({
      target_lng,
      source_lng,
      knownLocales,
    });
    if (droppedUnknown.length > 0) {
      req.payload.logger?.warn(
        `[payload-plugin-translator] enqueue on "${collectionSlug}": ignoring unknown target locale(s) ${droppedUnknown.join(
          ", "
        )} (configured locales: ${[...knownLocales].join(", ")}).`
      );
    }
    if (targets.length === 0) {
      throw new GuardError(400, "No valid target locales to translate into");
    }

    if (!select_all && collection_id.length > maxDocumentsPerRequest) {
      throw new GuardError(
        400,
        `Select at most ${maxDocumentsPerRequest} documents per translation request`
      );
    }
    const collectionIds = select_all
      ? await allTranslatableIds(caller, collectionSlug, maxDocumentsPerRequest)
      : await requireTranslatable(caller, collectionSlug, collection_id);

    const tasks = collectionIds.flatMap((id) =>
      targets.map((targetLng) => ({
        collectionSlug,
        collectionId: id,
        sourceLng: source_lng,
        targetLng,
        strategy,
        publishOnTranslation: publish_on_translation,
      }))
    );

    const runner = this.deps.taskRunnerFactory.create(req.payload);
    const assigned = await runner.enqueue(tasks, {
      requester: asRequester(principal.user.id, principal.user.collection),
    });

    return {
      data: {
        success: true,
        queued: tasks.length,
        documents: collectionIds.length,
        ...(assigned ? { assignments: toAssignmentOutputs(assigned) } : {}),
      },
    };
  };
}
