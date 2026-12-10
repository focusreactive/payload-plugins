import { describe, expect, it, vi } from "vitest";
import {
  type Block,
  type CollectionConfig,
  type Config,
  type Field,
  type Payload,
  sanitizeConfig,
  type Tab,
} from "payload";

import {
  type BlockLike,
  classifyField,
  type FieldLike,
  projectFieldsToFieldLike,
} from "../../../../core/kernel/field-traversal/index.js";
import type { LeafFieldLike, TabLike } from "../../../../core/kernel/field-traversal/types.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { ConfigModifier } from "../../../../types/ConfigModifier.js";
import { chain } from "../../../shared/payload/contribute.js";
import type { SanitizedPayload } from "../StoredOnce.shapes.js";
import { configureStoredOnce } from "../StoredOnce.wiring.js";
import { titleSharedByBlockAndLocalizedGroup } from "./fixtures/titleSharedByBlockAndLocalizedGroup.js";

const managedByTheMap = (schemaMap: CollectionSchemaMap) => {
  return { collections: new Set(schemaMap.keys()), globals: new Set<string>() };
};

type OnInit = NonNullable<Config["onInit"]>;

type Options = {
  blocks?: Block[];
  onInit?: (schemaMap: CollectionSchemaMap) => OnInit;
  after?: (schemaMap: CollectionSchemaMap) => ConfigModifier;
};

const featureBlock = (): Block => {
  return {
    slug: "feature",
    labels: { plural: "Features", singular: "Feature" },
    fields: [
      { name: "title", type: "text", localized: true },
      { name: "text", type: "textarea", localized: true },
      { name: "url", type: "text" },
      {
        name: "points",
        type: "array",
        fields: [{ name: "text", type: "text", localized: true }],
      },
    ],
  };
};

const quoteBlock = (): Block => {
  return {
    slug: "quote",
    labels: { plural: "Quotes", singular: "Quote" },
    fields: [
      { name: "text", type: "textarea", localized: true },
      { name: "author", type: "text" },
    ],
  };
};

const blocksLab = (): CollectionConfig => {
  const feature = featureBlock();
  const quote = quoteBlock();
  return {
    slug: "blocks-lab",
    admin: { useAsTitle: "title" },
    labels: { plural: "Blocks lab", singular: "Blocks lab" },
    fields: [
      { name: "title", type: "text", localized: true, required: true },
      {
        name: "localizedSections",
        label: "Localized blocks (own rows per locale)",
        type: "blocks",
        localized: true,
        blocks: [feature, quote],
      },
      {
        name: "sharedSections",
        label: "Shared blocks (one row for every locale)",
        type: "blocks",
        blocks: [feature, quote],
      },
    ],
  };
};

const collection = (slug: string, fields: Field[]): CollectionConfig => {
  return { slug, fields };
};

const prepare = (collections: CollectionConfig[], options: Options = {}) => {
  const schemaMap: CollectionSchemaMap = new Map(
    collections.map((entry) => [entry.slug, projectFieldsToFieldLike(entry.fields, options.blocks)])
  );
  const before = structuredClone(schemaMap);
  const host = {
    secret: "test-secret",
    localization: { locales: ["en", "de"], defaultLocale: "en" },
    collections,
    blocks: options.blocks,
    onInit: options.onInit?.(schemaMap),
  } as unknown as Config;
  const configured = configureStoredOnce(schemaMap, managedByTheMap(schemaMap))(host);
  const config = options.after ? options.after(schemaMap)(configured) : configured;
  return { schemaMap, before, config };
};

const quietLogger = () => {
  return {
    warn: vi.fn<(message: string) => void>(),
    error: vi.fn<(details: Record<string, unknown>) => void>(),
  };
};

const onInitOf = (config: { onInit?: OnInit }): OnInit => {
  if (!config.onInit) {
    throw new Error("the step installed no onInit");
  }
  return config.onInit;
};

const start = async (onInit: OnInit, payload: SanitizedPayload): Promise<void> => {
  await onInit(payload as unknown as Payload);
};

const boot = async (collections: CollectionConfig[], options: Options = {}) => {
  const { schemaMap, before, config } = prepare(collections, options);
  const sanitized = await sanitizeConfig(config);
  const logger = quietLogger();
  const payload: SanitizedPayload = { config: sanitized, logger };
  const onInit = onInitOf(sanitized);
  await start(onInit, payload);
  return { schemaMap, before, logger, payload, onInit };
};

const startHandBuilt = (schemaMap: CollectionSchemaMap, sanitized: SanitizedPayload["config"]) => {
  const config = configureStoredOnce(
    schemaMap,
    managedByTheMap(schemaMap)
  )({
    secret: "test-secret",
    collections: [],
  } as unknown as Config);
  const onInit = onInitOf(config);
  const logger = quietLogger();
  return { run: () => start(onInit, { config: sanitized, logger }), logger };
};

const fieldsOf = (schemaMap: CollectionSchemaMap, slug: string): FieldLike[] => {
  const fields = schemaMap.get(slug);
  if (!fields) {
    throw new Error(`no copy for ${slug}`);
  }
  return fields;
};

const fieldAt = (fields: FieldLike[], path: string): FieldLike => {
  let scope = fields;
  let found: FieldLike | undefined;
  for (const step of path.split(".")) {
    const block = found?.blocks?.find((candidate) => candidate.slug === step);
    if (block) {
      scope = block.fields;
      found = undefined;
    } else {
      found = scope.find((candidate) => candidate.name === step);
      if (!found) {
        throw new Error(`no ${step} on the way to ${path}`);
      }
      scope = found.fields ?? [];
    }
  }
  if (!found) {
    throw new Error(`${path} ends on a block, not a field`);
  }
  return found;
};

const leafAt = (fields: FieldLike[], path: string): LeafFieldLike => {
  const structure = classifyField(fieldAt(fields, path));
  if (structure.kind !== "leaf") {
    throw new Error(`${path} is not a leaf`);
  }
  return structure.field;
};

const warning = (logger: ReturnType<typeof quietLogger>): string => {
  const message = logger.warn.mock.calls[0]?.[0];
  if (message === undefined) {
    throw new Error("nothing was warned");
  }
  return message;
};

const namedPaths = (message: string): string[] => {
  return message.match(/[\w-]+(?:\.[\w-]+)+/gu) ?? [];
};

const SHARED_LEAVES = [
  "sharedSections.feature.title",
  "sharedSections.feature.text",
  "sharedSections.feature.points.text",
  "sharedSections.quote.text",
];

const LOCALIZED_LEAVES = [
  "localizedSections.feature.title",
  "localizedSections.feature.text",
  "localizedSections.feature.points.text",
  "localizedSections.quote.text",
];

const labLeaves = (schemaMap: CollectionSchemaMap, paths: string[]): LeafFieldLike[] => {
  const fields = fieldsOf(schemaMap, "blocks-lab");
  return paths.map((path) => leafAt(fields, path));
};

describe("configureStoredOnce — the blocks lab", () => {
  it("blocks lab: warns exactly once", async () => {
    const { logger } = await boot([blocksLab()]);

    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("blocks lab: the warning names exactly the leaves of the shared use, two levels down included", async () => {
    const { logger } = await boot([blocksLab()]);

    expect(namedPaths(warning(logger)).sort()).toEqual(
      SHARED_LEAVES.map((path) => `blocks-lab.${path}`).sort()
    );
  });

  it("blocks lab: the warning lists its paths sorted", async () => {
    const { logger } = await boot([blocksLab()]);
    const paths = namedPaths(warning(logger));

    expect(paths).toEqual([...paths].sort());
  });

  it("blocks lab: the warning names no path of the localized use", async () => {
    const { logger } = await boot([blocksLab()]);

    expect(warning(logger)).not.toContain("localizedSections");
  });

  it("blocks lab: the shared use's leaves lose localized in the copy", async () => {
    const { schemaMap } = await boot([blocksLab()]);

    expect(labLeaves(schemaMap, SHARED_LEAVES).map((leaf) => "localized" in leaf)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it("blocks lab: the shared use's leaves are marked stored once", async () => {
    const { schemaMap } = await boot([blocksLab()]);

    expect(labLeaves(schemaMap, SHARED_LEAVES).map((leaf) => leaf.storedOnce)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("blocks lab: the localized use's leaves keep localized", async () => {
    const { schemaMap } = await boot([blocksLab()]);

    expect(labLeaves(schemaMap, LOCALIZED_LEAVES).map((leaf) => leaf.localized)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("blocks lab: the localized use's leaves are not marked stored once", async () => {
    const { schemaMap } = await boot([blocksLab()]);

    expect(labLeaves(schemaMap, LOCALIZED_LEAVES).map((leaf) => "storedOnce" in leaf)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("configureStoredOnce — one object in two uses", () => {
  const acrossCollections = () => {
    const quote = quoteBlock();
    return [
      collection("first", [{ name: "sections", type: "blocks", localized: true, blocks: [quote] }]),
      collection("second", [{ name: "sections", type: "blocks", blocks: [quote] }]),
    ];
  };

  it("across collections: the later collection's leaf loses localized", async () => {
    const { schemaMap } = await boot(acrossCollections());

    expect(fieldAt(fieldsOf(schemaMap, "second"), "sections.quote.text")).not.toHaveProperty(
      "localized"
    );
  });

  it("across collections: the warning names the later collection's leaf", async () => {
    const { logger } = await boot(acrossCollections());

    expect(namedPaths(warning(logger))).toContain("second.sections.quote.text");
  });

  it("across collections: the earlier collection's leaf keeps localized", async () => {
    const { schemaMap } = await boot(acrossCollections());

    expect(fieldAt(fieldsOf(schemaMap, "first"), "sections.quote.text").localized).toBe(true);
  });

  const inLocalizedGroupAndAtTopLevel = (field: Field) => {
    return [
      collection("first", [{ name: "box", type: "group", localized: true, fields: [field] }]),
      collection("second", [field]),
    ];
  };

  const plainField = () => {
    return inLocalizedGroupAndAtTopLevel({ name: "label", type: "text", localized: true });
  };

  it("plain field: loses localized where it sits at the top level", async () => {
    const { schemaMap } = await boot(plainField());

    expect(fieldAt(fieldsOf(schemaMap, "second"), "label")).not.toHaveProperty("localized");
  });

  it("plain field: the warning names it", async () => {
    const { logger } = await boot(plainField());

    expect(namedPaths(warning(logger))).toContain("second.label");
  });

  it("plain field: keeps localized inside the localized group", async () => {
    const { schemaMap } = await boot(plainField());

    expect(fieldAt(fieldsOf(schemaMap, "first"), "box.label").localized).toBe(true);
  });

  const reusedContainer = () => {
    return inLocalizedGroupAndAtTopLevel({
      name: "items",
      type: "array",
      localized: true,
      fields: [{ name: "text", type: "text", localized: true }],
    });
  };

  it("a reused localized container loses localized where Payload stores it once", async () => {
    const { schemaMap } = await boot(reusedContainer());

    expect(fieldAt(fieldsOf(schemaMap, "second"), "items")).not.toHaveProperty("localized");
  });

  it("a corrected container is not marked stored once", async () => {
    const { schemaMap } = await boot(reusedContainer());

    expect(fieldAt(fieldsOf(schemaMap, "second"), "items")).not.toHaveProperty("storedOnce");
  });

  it("a corrected container is named in the warning", async () => {
    const { logger } = await boot(reusedContainer());

    expect(namedPaths(warning(logger))).toContain("second.items");
  });

  it("a reused localized container keeps localized inside the localized group", async () => {
    const { schemaMap } = await boot(reusedContainer());

    expect(fieldAt(fieldsOf(schemaMap, "first"), "box.items").localized).toBe(true);
  });

  const reusedGroup = () => {
    return inLocalizedGroupAndAtTopLevel({
      name: "seo",
      type: "group",
      localized: true,
      fields: [{ name: "title", type: "text", localized: true }],
    });
  };

  it("reused group: the group at the top level loses localized and gets no marker", async () => {
    const { schemaMap } = await boot(reusedGroup());
    const seo = fieldAt(fieldsOf(schemaMap, "second"), "seo");

    expect(["localized" in seo, "storedOnce" in seo]).toEqual([false, false]);
  });

  it("reused group: its leaf at the top level loses localized and is marked stored once", async () => {
    const { schemaMap } = await boot(reusedGroup());

    expect(leafAt(fieldsOf(schemaMap, "second"), "seo.title")).toStrictEqual({
      name: "title",
      type: "text",
      storedOnce: true,
    });
  });

  it("reused group: the one warning names exactly the group and its leaf at the top level", async () => {
    const { logger } = await boot(reusedGroup());

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(namedPaths(warning(logger)).sort()).toEqual(["second.seo", "second.seo.title"]);
  });

  it("reused group: inside the localized group the group and its leaf keep localized and have no marker", async () => {
    const { schemaMap } = await boot(reusedGroup());
    const fields = fieldsOf(schemaMap, "first");
    const kept = ["box.seo", "box.seo.title"].map((path) => fieldAt(fields, path));

    expect(kept.map((field) => [field.localized, "storedOnce" in field])).toEqual([
      [true, false],
      [true, false],
    ]);
  });
});

describe("configureStoredOnce — when nothing disagrees", () => {
  const agreeing = () => {
    return [
      collection("pages", [
        { name: "title", type: "text", localized: true },
        {
          name: "box",
          type: "group",
          localized: true,
          fields: [{ name: "label", type: "text", localized: true }],
        },
        { name: "localizedSections", type: "blocks", localized: true, blocks: [quoteBlock()] },
        { name: "sharedSections", type: "blocks", blocks: [quoteBlock()] },
      ]),
    ];
  };

  it("no mismatch: nothing is warned and nothing is reported as an error", async () => {
    const { logger } = await boot(agreeing());

    expect([logger.warn.mock.calls.length, logger.error.mock.calls.length]).toEqual([0, 0]);
  });

  it("no mismatch: the copy is left exactly as it was", async () => {
    const { schemaMap, before } = await boot(agreeing());

    expect(schemaMap).toStrictEqual(before);
  });

  const withNestedLocalizedKept = async () => {
    vi.stubEnv("PAYLOAD_DO_NOT_SANITIZE_LOCALIZED_PROPERTY", "true");
    try {
      return await boot([blocksLab()]);
    } finally {
      vi.unstubAllEnvs();
    }
  };

  it("keeps nested localized: when Payload keeps nested localized, the copy is left as it was", async () => {
    const { schemaMap, before } = await withNestedLocalizedKept();

    expect(schemaMap).toStrictEqual(before);
  });

  it("keeps nested localized: when Payload keeps nested localized, nothing is warned", async () => {
    const { logger } = await withNestedLocalizedKept();

    expect(logger.warn).not.toHaveBeenCalled();
  });

  const sharedDeclaredFirst = () => {
    const quote = quoteBlock();
    return [
      collection("pages", [
        { name: "sharedSections", type: "blocks", blocks: [quote] },
        { name: "localizedSections", type: "blocks", localized: true, blocks: [quote] },
      ]),
    ];
  };

  it("declared first: a shared use declared first leaves the field localized in both uses", async () => {
    const { schemaMap } = await boot(sharedDeclaredFirst());
    const fields = fieldsOf(schemaMap, "pages");

    expect([
      fieldAt(fields, "sharedSections.quote.text").localized,
      fieldAt(fields, "localizedSections.quote.text").localized,
    ]).toEqual([true, true]);
  });

  it("declared first: a shared use declared first is not warned about", async () => {
    const { logger } = await boot(sharedDeclaredFirst());

    expect(logger.warn).not.toHaveBeenCalled();
  });

  const byReference = () => {
    const blocks: Block[] = [quoteBlock()];
    const collections = [
      collection("first", [
        {
          name: "sections",
          type: "blocks",
          localized: true,
          blockReferences: ["quote"],
          blocks: [],
        },
      ]),
      collection("second", [
        { name: "sections", type: "blocks", blockReferences: ["quote"], blocks: [] },
      ]),
    ];
    return { blocks, collections };
  };

  it("block references: two slug references with no field object shared elsewhere leave the copy as it was", async () => {
    const { blocks, collections } = byReference();
    const { schemaMap, before } = await boot(collections, { blocks });

    expect(schemaMap).toStrictEqual(before);
  });

  it("block references: two slug references with no field object shared elsewhere are not warned about", async () => {
    const { blocks, collections } = byReference();
    const { logger } = await boot(collections, { blocks });

    expect(logger.warn).not.toHaveBeenCalled();
  });
});

describe("configureStoredOnce — fields reached through block references", () => {
  const trace = () => {
    const { blocks, collections } = titleSharedByBlockAndLocalizedGroup();
    return boot(collections, { blocks });
  };

  it("trace: the shared use of the config block loses localized", async () => {
    const { schemaMap } = await trace();

    expect(fieldAt(fieldsOf(schemaMap, "pages"), "sections.cta.title")).not.toHaveProperty(
      "localized"
    );
  });

  it("trace: the shared use of the config block is marked stored once", async () => {
    const { schemaMap } = await trace();

    expect(leafAt(fieldsOf(schemaMap, "pages"), "sections.cta.title").storedOnce).toBe(true);
  });

  it("trace: the warning names exactly the shared use of the config block", async () => {
    const { logger } = await trace();

    expect(namedPaths(warning(logger))).toEqual(["pages.sections.cta.title"]);
  });

  it("trace: the localized group sharing the field object keeps localized", async () => {
    const { schemaMap } = await trace();

    expect(fieldAt(fieldsOf(schemaMap, "posts"), "meta.title").localized).toBe(true);
  });

  it("trace: the localized use of the config block keeps localized", async () => {
    const { schemaMap } = await trace();

    expect(fieldAt(fieldsOf(schemaMap, "pages"), "localizedSections.cta.title").localized).toBe(
      true
    );
  });

  const objectInReferences = () => {
    const quote = quoteBlock();
    return [
      collection("pages", [
        {
          name: "localizedSections",
          type: "blocks",
          localized: true,
          blockReferences: [quote],
          blocks: [],
        },
        { name: "sharedSections", type: "blocks", blockReferences: [quote], blocks: [] },
      ]),
    ];
  };

  it("object in block references: the shared use's leaf loses localized", async () => {
    const { schemaMap } = await boot(objectInReferences());

    expect(leafAt(fieldsOf(schemaMap, "pages"), "sharedSections.quote.text")).toEqual({
      name: "text",
      type: "textarea",
      storedOnce: true,
    });
  });

  it("object in block references: the warning names the shared use's leaf", async () => {
    const { logger } = await boot(objectInReferences());

    expect(namedPaths(warning(logger))).toEqual(["pages.sharedSections.quote.text"]);
  });

  it("object in block references: the localized use's leaf keeps localized", async () => {
    const { schemaMap } = await boot(objectInReferences());

    expect(fieldAt(fieldsOf(schemaMap, "pages"), "localizedSections.quote.text").localized).toBe(
      true
    );
  });

  const nestedReference = () => {
    const { blocks, collections } = titleSharedByBlockAndLocalizedGroup();
    blocks.push({
      slug: "outer",
      fields: [{ name: "inner", type: "blocks", blockReferences: ["cta"], blocks: [] }],
    });
    collections.push(
      collection("landing", [
        { name: "sections", type: "blocks", blockReferences: ["outer"], blocks: [] },
      ])
    );
    return boot(collections, { blocks });
  };

  it("nested reference: a leaf reached through two references loses localized", async () => {
    const { schemaMap } = await nestedReference();

    expect(leafAt(fieldsOf(schemaMap, "landing"), "sections.outer.inner.cta.title")).toEqual({
      name: "title",
      type: "text",
      storedOnce: true,
    });
  });

  it("nested reference: the warning names the leaf reached through two references", async () => {
    const { logger } = await nestedReference();

    expect(namedPaths(warning(logger))).toContain("landing.sections.outer.inner.cta.title");
  });

  const referencesItself = () => {
    const blocks: Block[] = [
      {
        slug: "section",
        fields: [
          { name: "title", type: "text", localized: true },
          { name: "children", type: "blocks", blockReferences: ["section"], blocks: [] },
        ],
      },
    ];
    const collections = [
      collection("pages", [
        { name: "sections", type: "blocks", blockReferences: ["section"], blocks: [] },
      ]),
    ];
    return boot(collections, { blocks });
  };

  it("references itself: a block that references itself by slug is walked without an error", async () => {
    const { logger } = await referencesItself();

    expect(logger.error).not.toHaveBeenCalled();
  });

  it("references itself: a block that references itself by slug is not warned about", async () => {
    const { logger } = await referencesItself();

    expect(logger.warn).not.toHaveBeenCalled();
  });

  const unknownSlug = async (sanitizedBlocks?: BlockLike[]) => {
    const fields: FieldLike[] = [
      { name: "sections", type: "blocks", blocks: [], blockReferences: ["ghost", "cta"] },
    ];
    const cta: BlockLike = {
      slug: "cta",
      fields: [{ name: "title", type: "text", localized: true }],
    };
    const schemaMap: CollectionSchemaMap = new Map([
      ["pages", projectFieldsToFieldLike(fields, [cta])],
    ]);
    const before = structuredClone(schemaMap);
    const { run, logger } = startHandBuilt(schemaMap, {
      collections: [{ slug: "pages", fields }],
      blocks: sanitizedBlocks,
    });
    await run();
    return { schemaMap, before, logger };
  };

  it("unknown slug: a slug the sanitized config does not define throws nothing", async () => {
    const { logger } = await unknownSlug([]);

    expect(logger.error).not.toHaveBeenCalled();
  });

  it("unknown slug: a slug the sanitized config does not define claims nothing", async () => {
    const { schemaMap, before, logger } = await unknownSlug([]);

    expect(logger.warn).not.toHaveBeenCalled();
    expect(schemaMap).toStrictEqual(before);
  });

  it("unknown slug: a sanitized config with no blocks at all throws and claims nothing", async () => {
    const { schemaMap, before, logger } = await unknownSlug();

    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(schemaMap).toStrictEqual(before);
  });
});

describe("configureStoredOnce — a block that holds itself", () => {
  const holdsItself = () => {
    const text: FieldLike = { name: "text", type: "text", localized: true };
    const nest: BlockLike = { slug: "nest", fields: [text] };
    nest.fields.push({ name: "children", type: "blocks", blocks: [nest] });
    const fields: FieldLike[] = [
      { name: "localizedSections", type: "blocks", localized: true, blocks: [nest] },
      { name: "sharedSections", type: "blocks", blocks: [nest] },
    ];
    const schemaMap: CollectionSchemaMap = new Map([["pages", projectFieldsToFieldLike(fields)]]);
    delete text.localized;
    const { run, logger } = startHandBuilt(schemaMap, { collections: [{ slug: "pages", fields }] });
    return { run, logger, schemaMap };
  };

  it("holds itself: onInit over a block that holds itself comes to an end", async () => {
    const { run } = holdsItself();

    await expect(run()).resolves.toBeUndefined();
  });

  it("holds itself: the shared use's leaf loses localized and is marked stored once", async () => {
    const { run, schemaMap } = holdsItself();
    await run();

    expect(leafAt(fieldsOf(schemaMap, "pages"), "sharedSections.nest.text")).toStrictEqual({
      name: "text",
      type: "text",
      storedOnce: true,
    });
  });

  it("holds itself: the warning names exactly the shared use's leaf", async () => {
    const { run, logger } = holdsItself();
    await run();

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(namedPaths(warning(logger))).toEqual(["pages.sharedSections.nest.text"]);
  });

  it("holds itself: the localized use's leaf keeps localized and has no marker", async () => {
    const { run, schemaMap } = holdsItself();
    await run();

    expect(leafAt(fieldsOf(schemaMap, "pages"), "localizedSections.nest.text")).toStrictEqual({
      name: "text",
      type: "text",
      localized: true,
    });
  });

  it("holds itself: a block that holds itself is walked without an error", async () => {
    const { run, logger } = holdsItself();
    await run();

    expect(logger.error).not.toHaveBeenCalled();
  });
});

const tabIn = (fields: readonly FieldLike[], name: string): TabLike => {
  const tab = fields
    .flatMap((field) => field.tabs ?? [])
    .find((candidate) => candidate.name === name);
  if (!tab) {
    throw new Error(`no tab ${name}`);
  }
  return tab;
};

const cardBlock = (): Block => {
  return {
    slug: "card",
    fields: [
      {
        type: "tabs",
        tabs: [
          {
            label: "Content",
            fields: [
              {
                type: "row",
                fields: [
                  {
                    type: "collapsible",
                    label: "More",
                    fields: [{ name: "title", type: "text", localized: true }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
};

describe("configureStoredOnce — tabs", () => {
  const leafTabReused = () => {
    const seo: Tab = { name: "seo", fields: [{ name: "title", type: "text", localized: true }] };
    return [
      collection("a", [
        { name: "meta", type: "group", localized: true, fields: [{ type: "tabs", tabs: [seo] }] },
      ]),
      collection("b", [{ type: "tabs", tabs: [seo] }]),
    ];
  };

  it("named tab: a leaf of a reused tab loses localized and is marked where Payload stores it once", async () => {
    const { schemaMap } = await boot(leafTabReused());

    expect(leafAt(tabIn(fieldsOf(schemaMap, "b"), "seo").fields, "title")).toStrictEqual({
      name: "title",
      type: "text",
      storedOnce: true,
    });
  });

  it("named tab: the warning names exactly the leaf of the reused tab", async () => {
    const { logger } = await boot(leafTabReused());

    expect(namedPaths(warning(logger))).toEqual(["b.seo.title"]);
  });

  it("named tab: the leaf keeps localized in the tab inside the localized group", async () => {
    const { schemaMap } = await boot(leafTabReused());
    const meta = fieldAt(fieldsOf(schemaMap, "a"), "meta").fields ?? [];

    expect(leafAt(tabIn(meta, "seo").fields, "title").localized).toBe(true);
  });

  const localizedTabReused = () => {
    const meta: Tab = {
      name: "meta",
      localized: true,
      fields: [{ name: "summary", type: "text", localized: true }],
    };
    return [
      collection("a", [
        { name: "box", type: "group", localized: true, fields: [{ type: "tabs", tabs: [meta] }] },
      ]),
      collection("b", [{ type: "tabs", tabs: [meta] }]),
    ];
  };

  it("named tab: Payload keeps a reused localized tab's own localized and deletes its leaf's", async () => {
    const { payload } = await boot(localizedTabReused());
    const sanitizedB = payload.config.collections.find((entry) => entry.slug === "b");
    const tab = tabIn(sanitizedB?.fields ?? [], "meta");

    expect([tab.localized, leafAt(tab.fields, "summary").localized]).toEqual([true, undefined]);
  });

  it("named tab: a reused localized tab keeps localized on the tab and its leaf in the copy", async () => {
    const { schemaMap } = await boot(localizedTabReused());
    const tab = tabIn(fieldsOf(schemaMap, "b"), "meta");

    expect([tab.localized, leafAt(tab.fields, "summary").localized]).toEqual([true, true]);
  });

  it("named tab: a reused localized tab is neither warned about nor reported as an error", async () => {
    const { logger } = await boot(localizedTabReused());

    expect([logger.warn.mock.calls.length, logger.error.mock.calls.length]).toEqual([0, 0]);
  });

  const tabStoredOnceByHand = async () => {
    const declared: FieldLike[] = [
      {
        type: "tabs",
        tabs: [{ name: "seo", localized: true, fields: [{ name: "title", type: "text" }] }],
      },
    ];
    const sanitized: FieldLike[] = [
      { type: "tabs", tabs: [{ name: "seo", fields: [{ name: "title", type: "text" }] }] },
    ];
    const schemaMap: CollectionSchemaMap = new Map([["d", projectFieldsToFieldLike(declared)]]);
    const { run, logger } = startHandBuilt(schemaMap, {
      collections: [{ slug: "d", fields: sanitized }],
    });
    await run();
    return { schemaMap, logger };
  };

  it("named tab: a tab Payload stores once loses localized in the copy and gets no marker", async () => {
    const { schemaMap } = await tabStoredOnceByHand();

    expect(tabIn(fieldsOf(schemaMap, "d"), "seo")).toStrictEqual({
      name: "seo",
      fields: [{ name: "title", type: "text" }],
    });
  });

  it("named tab: the warning names exactly the tab Payload stores once", async () => {
    const { logger } = await tabStoredOnceByHand();

    expect(namedPaths(warning(logger))).toEqual(["d.seo"]);
  });

  const throughTransparent = () => {
    const card = cardBlock();
    return [
      collection("pages", [
        { name: "localizedSections", type: "blocks", localized: true, blocks: [card] },
        { name: "sharedSections", type: "blocks", blocks: [card] },
      ]),
    ];
  };

  const cardTitle = (fields: FieldLike[], list: string): FieldLike => {
    const card = fieldAt(fields, list).blocks?.find((block) => block.slug === "card");
    const title = card?.fields[0]?.tabs?.[0]?.fields[0]?.fields?.[0]?.fields?.[0];
    if (!title) {
      throw new Error(`no card title under ${list}`);
    }
    return title;
  };

  it("transparent: the warning names a leaf under an unnamed tab, a row and a collapsible by its data path", async () => {
    const { logger } = await boot(throughTransparent());

    expect(namedPaths(warning(logger))).toEqual(["pages.sharedSections.card.title"]);
  });

  it("transparent: the shared use's leaf loses localized and is marked stored once", async () => {
    const { schemaMap } = await boot(throughTransparent());

    expect(cardTitle(fieldsOf(schemaMap, "pages"), "sharedSections")).toStrictEqual({
      name: "title",
      type: "text",
      storedOnce: true,
    });
  });

  it("transparent: the localized use's leaf keeps localized", async () => {
    const { schemaMap } = await boot(throughTransparent());

    expect(cardTitle(fieldsOf(schemaMap, "pages"), "localizedSections").localized).toBe(true);
  });
});

describe("configureStoredOnce — its place among the onInit steps", () => {
  const sharedQuoteCorrected = (schemaMap: CollectionSchemaMap): boolean => {
    return !(
      "localized" in fieldAt(fieldsOf(schemaMap, "blocks-lab"), "sharedSections.quote.text")
    );
  };

  it("runs first: before the onInit the host already had", async () => {
    const seen: boolean[] = [];
    await boot([blocksLab()], {
      onInit: (schemaMap) => () => {
        seen.push(sharedQuoteCorrected(schemaMap));
      },
    });

    expect(seen).toEqual([true]);
  });

  it("runs first: before a step a later modifier chains after it", async () => {
    const seen: boolean[] = [];
    const after = (schemaMap: CollectionSchemaMap): ConfigModifier => {
      return (config) => ({
        ...config,
        onInit: chain(config.onInit, () => {
          seen.push(sharedQuoteCorrected(schemaMap));
        }),
      });
    };
    await boot([blocksLab()], { after });

    expect(seen).toEqual([true]);
  });

  it("second pass: a second onInit warns nothing more", async () => {
    const { onInit, payload, logger } = await boot([blocksLab()]);
    await start(onInit, payload);

    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("second pass: a second onInit changes nothing more in the copy", async () => {
    const { onInit, payload, schemaMap } = await boot([blocksLab()]);
    const afterFirst = structuredClone(schemaMap);
    await start(onInit, payload);

    expect(schemaMap).toStrictEqual(afterFirst);
  });

  const failing = async () => {
    const hostRan = vi.fn<OnInit>();
    const { config } = prepare([blocksLab()], { onInit: () => hostRan });
    const sanitized = await sanitizeConfig(config);
    const logger = quietLogger();
    const broken: SanitizedPayload = {
      config: {
        get collections(): SanitizedPayload["config"]["collections"] {
          throw new Error("collections cannot be read");
        },
      },
      logger,
    };
    return { run: () => start(onInitOf(sanitized), broken), logger, hostRan };
  };

  it("fails open: a throw inside the step does not reject onInit", async () => {
    const { run } = await failing();

    await expect(run()).resolves.toBeUndefined();
  });

  it("fails open: a throw inside the step is reported through logger.error", async () => {
    const { run, logger } = await failing();
    await run();

    expect(logger.error).toHaveBeenCalled();
  });

  it("fails open: the host's own onInit still runs after the step failed", async () => {
    const { run, hostRan } = await failing();
    await run();

    expect(hostRan).toHaveBeenCalledTimes(1);
  });
});
