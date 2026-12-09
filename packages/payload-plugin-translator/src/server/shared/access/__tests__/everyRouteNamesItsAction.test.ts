import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Endpoint, PayloadRequest } from "payload";

import { createCancelRoute } from "../../../features/cancel/route.js";
import {
  createEnqueueListRoute,
  createEnqueueRoute,
} from "../../../features/enqueue-translation/route.js";
import { createGetCollectionStatusRoute } from "../../../features/get-collection-status/route.js";
import { createGetDocumentStateRoute } from "../../../features/get-document-state/route.js";
import { createGetListStateRoute } from "../../../features/get-list-state/route.js";
import { createGetViewDocumentsRoute } from "../../../features/get-view-documents/route.js";
import { createGetDocumentStatusRoute } from "../../../features/get-document-status/route.js";
import { createRunRoute } from "../../../features/run-translation/route.js";
import {
  createDismissStalenessRoute,
  createGetDocumentStalenessRoute,
} from "../../../features/staleness/route.js";
import { createFieldRoute } from "../../../features/translate-field/route.js";
import type { TaskRunnerFactory } from "../../../modules/task-runner/index.js";
import type { DocumentStalenessFactory } from "../../../modules/provenance/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { TranslatorAction } from "../../../../types/TranslatorAction.js";
import type { TranslatorAccess, TranslatorCapability } from "../types.js";
import { capabilityOf } from "../capabilities.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { translationLanguages } from "../../../features/_lib/index.js";
import {
  DEFAULT_FIELD_TEXT_LIMIT,
  DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
} from "../../../../settings.js";

const unreachable = (): never => {
  throw new Error("the guard refuses first, so nothing behind it may run");
};

const availableCollections = new Set<CollectionSlug>();
const taskRunnerFactory: TaskRunnerFactory = {
  create: unreachable,
  capabilities: { stop: true, run: true },
  report: vi.fn(),
};
const stalenessFactory: DocumentStalenessFactory = unreachable;
const translationProvider: TranslationProvider = { translate: unreachable };
const schemaMap: CollectionSchemaMap = new Map();
const runRecordStoreFactory = () => storeDouble();

type RouteUnderTest = {
  readonly factory: string;
  readonly build: (access: TranslatorAccess) => Endpoint;
};

const enqueueListRoute = (access: TranslatorAccess): Endpoint =>
  createEnqueueListRoute(
    taskRunnerFactory,
    runRecordStoreFactory,
    {
      availableCollections,
      canHoldText: () => false,
      holdsText: () => false,
      maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
      access,
    },
    access
  );

const aRequest = (): PayloadRequest =>
  ({
    headers: new Headers(),
    user: { id: "anna", collection: "users" },
    payload: {},
  }) as unknown as PayloadRequest;

const routeForEveryAction: Record<TranslatorAction, RouteUnderTest> = {
  enqueue: {
    factory: "createEnqueueRoute",
    build: (access) =>
      createEnqueueRoute(
        taskRunnerFactory,
        runRecordStoreFactory,
        {
          availableCollections,
          canHoldText: () => false,
          holdsText: () => false,
          maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
          access,
        },
        access
      ),
  },
  "enqueue-list": { factory: "createEnqueueListRoute", build: enqueueListRoute },
  run: {
    factory: "createRunRoute",
    build: (access) =>
      createRunRoute(
        { availableCollections, access },
        taskRunnerFactory,
        runRecordStoreFactory,
        access
      ),
  },
  cancel: {
    factory: "createCancelRoute",
    build: (access) =>
      createCancelRoute(
        { availableCollections, access, maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST },
        taskRunnerFactory,
        runRecordStoreFactory,
        access
      ),
  },
  "document-status": {
    factory: "createGetDocumentStatusRoute",
    build: (access) =>
      createGetDocumentStatusRoute({ availableCollections }, runRecordStoreFactory, access),
  },
  "collection-status": {
    factory: "createGetCollectionStatusRoute",
    build: (access) =>
      createGetCollectionStatusRoute(
        { availableCollections, failedWindowMs: 0 },
        runRecordStoreFactory,
        access
      ),
  },
  "document-staleness": {
    factory: "createGetDocumentStalenessRoute",
    build: (access) =>
      createGetDocumentStalenessRoute({ availableCollections, stalenessFactory }, access),
  },
  "dismiss-staleness": {
    factory: "createDismissStalenessRoute",
    build: (access) =>
      createDismissStalenessRoute({ availableCollections, stalenessFactory }, access),
  },
  "translate-field": {
    factory: "createFieldRoute",
    build: (access) =>
      createFieldRoute({
        access,
        schemaMap,
        translationProvider,
        walk: translationLanguages(),
        fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
      }),
  },
};

const refusingGuard = () => ({
  translate: vi.fn().mockReturnValue(false),
  translateInBulk: vi.fn().mockReturnValue(false),
  publish: vi.fn().mockReturnValue(false),
  manageJobs: vi.fn().mockReturnValue(false),
});

const EVERY_CAPABILITY: readonly TranslatorCapability[] = [
  "translate",
  "translateInBulk",
  "publish",
  "manageJobs",
];

const asked = (access: ReturnType<typeof refusingGuard>): TranslatorCapability[] =>
  EVERY_CAPABILITY.filter((capability) => access[capability].mock.calls.length > 0);

const callIt = async (endpoint: Endpoint): Promise<void> => {
  await endpoint.handler(aRequest());
};

describe("every route asks the one capability its action names", () => {
  for (const [action, route] of Object.entries(routeForEveryAction) as [
    TranslatorAction,
    RouteUnderTest,
  ][]) {
    it(`${route.factory} asks ${capabilityOf(action)} and nothing else`, async () => {
      const access = refusingGuard();

      await callIt(route.build(access));

      expect(asked(access)).toEqual([capabilityOf(action)]);
    });

    it(`${route.factory} asks once`, async () => {
      const access = refusingGuard();

      await callIt(route.build(access));

      expect(access[capabilityOf(action)]).toHaveBeenCalledTimes(1);
    });
  }
});

describe("a read that answers better does not add an action", () => {
  it("guards the document-state route with the action its panel already asks about", async () => {
    const access = refusingGuard();

    await callIt(
      createGetDocumentStateRoute(
        {
          availableCollections,
          schemaMap,
          fingerprintOf: () => null,
          holdsText: () => false,
          failedWindowMs: 0,
        },
        runRecordStoreFactory,
        access
      )
    );

    expect(asked(access)).toEqual([capabilityOf("document-status")]);
  });

  it("guards the list-state route with the action its list already asks about", async () => {
    const access = refusingGuard();

    await callIt(
      createGetListStateRoute(
        { availableCollections, schemaMap: new Map(), failedWindowMs: 0, holdsText: () => false },
        runRecordStoreFactory,
        access
      )
    );

    expect(asked(access)).toEqual([capabilityOf("collection-status")]);
  });

  it("guards the view-documents route with the action the list already asks about", async () => {
    const access = refusingGuard();

    await callIt(
      createGetViewDocumentsRoute({ availableCollections, maxDocumentsPerRequest: 500 }, access)
    );

    expect(asked(access)).toEqual([capabilityOf("collection-status")]);
  });
});

const answersOnly = (allowed: TranslatorCapability): TranslatorAccess => ({
  translate: () => allowed === "translate",
  translateInBulk: () => allowed === "translateInBulk",
  publish: () => allowed === "publish",
  manageJobs: () => allowed === "manageJobs",
});

describe("a host may permit one enqueue route and refuse the other", () => {
  it("refuses the list route for a host that granted only the everyday capability", async () => {
    const response = await enqueueListRoute(answersOnly("translate")).handler(aRequest());

    expect(
      response.status,
      "nothing behind the guard may run, so the doubles throw if it does"
    ).toBe(403);
  });
});
