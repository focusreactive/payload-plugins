import type { CollectionSlug, PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import { authCollectionsOf, identityOf } from "../../shared/payload/identityOf.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import { extractLocaleCodes } from "../../modules/auto-translate/index.js";
import type { LocalizationLike } from "../../modules/auto-translate/index.js";
import {
  isCollectionAvailable,
  getAllCollectionIds,
  visibleIds,
} from "../_lib/collection-utils.js";

import { Locales } from "../../../core/domain/locales/index.js";

import { EnqueueInputSchema, toAssignmentOutputs } from "./model.js";
import type { EnqueueConfig } from "./model.js";

export class EnqueueTranslationHandler {
  private readonly config: EnqueueConfig;
  private readonly taskRunnerFactory: TaskRunnerFactory;

  constructor(config: EnqueueConfig, taskRunnerFactory: TaskRunnerFactory) {
    this.config = config;
    this.taskRunnerFactory = taskRunnerFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = EnqueueInputSchema.safeParse(await req.json?.());
    if (validationResult.error)
      return ServerResponse.validationError(validationResult.error.issues);

    const { source_lng, target_lng, collection_slug, strategy, publish_on_translation } =
      validationResult.data;

    const collectionSlug = isCollectionAvailable(collection_slug, this.config.availableCollections);
    if (!collectionSlug) {
      return ServerResponse.badRequest(
        "Content of this collection is not available for translation"
      );
    }

    const knownLocales = extractLocaleCodes(
      req.payload.config?.localization as LocalizationLike | undefined
    );
    if (!knownLocales) {
      return ServerResponse.badRequest(
        "Localization is not enabled in this Payload config; there are no target locales to translate into"
      );
    }

    if (!knownLocales.has(source_lng)) {
      return ServerResponse.badRequest(
        `source_lng "${source_lng}" is not one of this project's configured locales`
      );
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
      return ServerResponse.badRequest(
        "No valid target locales to translate into (all requested locales were the source or unknown)"
      );
    }

    const collectionIds = await this.requestedIds(req, collectionSlug, validationResult.data);
    if (!collectionIds) {
      return ServerResponse.forbidden("Some of the requested documents are not available to you");
    }

    const runner = this.taskRunnerFactory.create(req.payload);
    const tasks = collectionIds.flatMap((id) =>
      targets.map((targetLng) => ({
        collectionSlug,
        collectionId: id,
        sourceLng: source_lng,
        targetLng,
        strategy: strategy,
        publishOnTranslation: publish_on_translation,
      }))
    );

    const assigned = await runner.enqueue(
      tasks,
      identityOf(req, authCollectionsOf(req.payload), req.payload.logger)
    );

    return ServerResponse.success({
      success: true,
      queued: tasks.length,
      ...(assigned ? { assignments: toAssignmentOutputs(assigned) } : {}),
    });
  }

  /** `null` when the caller cannot read every document they named. */
  private async requestedIds(
    req: PayloadRequest,
    collectionSlug: CollectionSlug,
    { collection_id, select_all }: { collection_id: string[]; select_all?: boolean }
  ): Promise<string[] | null> {
    if (select_all) return getAllCollectionIds(req.payload, collectionSlug, req.user);

    const visible = await visibleIds(req.payload, collectionSlug, collection_id, req.user);
    return collection_id.every((id) => visible.has(id)) ? collection_id : null;
  }
}
