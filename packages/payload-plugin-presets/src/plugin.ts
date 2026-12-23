import {
  createGuardedPlugin,
  type Guard,
  type GuardedPluginOptions,
} from "@focus-reactive/payload-plugin-guard";
import type {
  Block,
  CollectionConfig,
  CollectionSlug,
  Config,
  Field,
  Plugin,
  StaticLabel,
  Tab,
} from "payload";

import { createPresetBlockTemplates, withBlockTemplates } from "./blockTemplates";
import { ADMIN_GROUP, DEFAULT_PAGE_TEMPLATES_SLUG, PACKAGE_NAME } from "./constants";
import { PRESETS_SKILL } from "./mcp/skill";
import { capturedFieldsOf } from "./pageTemplates/capturedFields";
import { createPageTemplatesCollection } from "./pageTemplates/collection";
import type {
  CapturedField,
  PageTemplatesClientConfig,
  PageTemplatesOptions,
} from "./pageTemplates/types";
import { withPageTemplateComponents } from "./pageTemplates/wire";

const DEFAULT_SLUG = "presets";

/**
 * Generates component path for Payload admin components.
 *
 * For npm packages: 'package-name/client#ComponentName'
 * For local dev: 'basePath/componentPath#ComponentName'
 *
 * @param packageName - npm package name or local path (e.g. '@focusreactive/payload-plugin-presets' or '@/plugins/presetsPlugin')
 * @param componentPath - relative path within plugin (e.g. 'components/PresetAdminComponentPreview')
 * @param componentName - exported component name
 */
export function getPluginComponentPath(
  packageName: string | undefined,
  componentPath: string,
  componentName: string,
  entry: "client" | "rsc" = "client"
): string {
  const resolvedName = packageName ?? PACKAGE_NAME;

  // If it looks like a local path (@/ or ./ or ../), use full component path
  if (
    resolvedName.startsWith("@/") ||
    resolvedName.startsWith("./") ||
    resolvedName.startsWith("../")
  ) {
    return `${resolvedName}/${componentPath}#${componentName}`;
  }

  // For npm package: 'package-name/client#Component' or 'package-name/rsc#Component'
  return `${resolvedName}/${entry}#${componentName}`;
}

/** Client-side config stored in admin.custom.presetsPlugin */
export interface PresetsPluginClientConfig {
  slug: CollectionSlug;
  presetTypes: string[];
  /** Keys to exclude at all nesting levels (id, blockType, etc.) */
  excludeKeys: string[];
  /** Media collection slug for preview images (default: 'media') */
  mediaCollection: string;
  pageTemplates?: PageTemplatesClientConfig;
}

export interface PresetType {
  /** Block slug to target - must match block.slug exactly */
  slug: string;
  /** Optional - falls back to block.labels.singular or slug */
  label?: StaticLabel;
  /** Optional - falls back to block.fields */
  fields?: Field[];
}

/** Internal resolved shape - all fields required after merging blockMap + overrides */
interface ResolvedPresetType {
  slug: string;
  label: StaticLabel;
  fields: Field[];
}

export interface PresetsPluginConfig {
  slug?: string;
  labels?: CollectionConfig["labels"];
  enabled?: boolean;
  /**
   * Override package name for component resolution.
   * Defaults to '@focusreactive/payload-plugin-presets'.
   * Set to a local path (e.g. '@/plugins/presetsPlugin') for local dev without npm.
   */
  packageName?: string;
  /** Media collection slug for preview images (default: 'media') */
  mediaCollection?: string;
  /** Override list - optional, defaults to [] */
  presetTypes?: PresetType[];
  /** Collection overrides; the collection's access comes from the access policy */
  overrides?: {
    /** Modify fields - receives default fields, return final fields */
    fields?: (defaultFields: Field[]) => Field[];
    /** All collection hooks */
    hooks?: CollectionConfig["hooks"];
    /** Admin config overrides */
    admin?: Partial<CollectionConfig["admin"]>;
  };
  pageTemplates?: PageTemplatesOptions;
}

const createPresetsCollection = (
  guard: Guard<never>,
  config: PresetsPluginConfig,
  resolvedPresetTypes: ResolvedPresetType[]
): CollectionConfig => {
  const {
    overrides = {},
    slug = DEFAULT_SLUG,
    labels = {
      singular: { en: "Preset", es: "Preset" },
      plural: { en: "Presets", es: "Presets" },
    },
    packageName,
    mediaCollection = "media",
  } = config;

  const previewFieldPath = getPluginComponentPath(
    packageName,
    "components/PresetAdminComponentPreview",
    "PresetAdminComponentPreview"
  );

  const previewCellPath = getPluginComponentPath(
    packageName,
    "components/PresetAdminComponentCellWrapper",
    "PresetAdminComponentCellWrapper"
  );

  const defaultFields: Field[] = [
    {
      name: "previewDisplay",
      label: { en: "Preview", es: "Vista previa" },
      type: "ui",
      admin: {
        position: "sidebar",
        components: {
          Field: previewFieldPath,
        },
      },
    },
    {
      name: "name",
      type: "text",
      required: true,
      label: { en: "Preset Name", es: "Nombre del Preset" },
      localized: true,
    },
    {
      name: "preview",
      type: "upload",
      relationTo: mediaCollection as CollectionSlug,
      admin: {
        description: {
          en: "The preview image for the preset",
          es: "La imagen de vista previa para el preset",
        },
        components: {
          Cell: previewCellPath,
        },
      },
    },
    {
      name: "presetBlock",
      type: "blocks",
      required: true,
      maxRows: 1,
      admin: { initCollapsed: true },
      label: { en: "Preset Block", es: "Bloque de Preset" },
      blocks: resolvedPresetTypes.map(({ slug: typeSlug, label, fields }) => ({
        slug: typeSlug,
        labels: {
          singular: label,
          plural: label,
        },
        fields,
      })),
    },
  ];

  const finalFields = overrides.fields ? overrides.fields(defaultFields) : defaultFields;

  return guard.collection({
    slug,
    labels,
    admin: {
      useAsTitle: "name",
      defaultColumns: ["name", "preview", "updatedAt"],
      group: ADMIN_GROUP,
      description: {
        en: "One preset = one block type. Add one block to store its field values.",
        es: "Un preset = un tipo de bloque. Añade un bloque para guardar sus valores.",
      },
      hidden: false,
      ...overrides.admin,
    },
    fields: finalFields,
    timestamps: true,
    hooks: overrides.hooks || {},
  });
};

function getBlocksFieldWithPresetsPath(packageName?: string): string {
  return getPluginComponentPath(
    packageName,
    "components/blocksDrawer/BlocksFieldWithPresets",
    "BlocksFieldWithPresets"
  );
}

export function getBlockAdminComponents(
  block: Block,
  packageName?: string,
  userLabels?: unknown[]
): NonNullable<Block["admin"]>["components"] {
  const userLabel = block.admin?.components?.Label;

  if (userLabel) {
    userLabels?.push(userLabel);
    const wrapperPath = getPluginComponentPath(
      packageName,
      "components/presetActions/BlockLabelServerWrapper",
      "BlockLabelServerWrapper",
      "rsc"
    );
    const [path, exportName] = wrapperPath.split("#");
    return {
      Label: {
        path,
        exportName,
        clientProps: { userLabel },
      },
    };
  }

  return {
    Label: getPluginComponentPath(
      packageName,
      "components/presetActions/BlockLabelWithPresets",
      "BlockLabelWithPresets"
    ),
  };
}

function resolveBlockLabel(block: Block): StaticLabel {
  const singular = block.labels?.singular;

  if (!singular || typeof singular === "function") return block.slug;

  return singular;
}

function fieldIsBlockType(field: Field): field is Extract<Field, { type: "blocks" }> {
  return field.type === "blocks";
}

function fieldHasSubFields(field: Field): field is Extract<Field, { fields: Field[] }> {
  return "fields" in field && Array.isArray((field as { fields?: unknown }).fields);
}

function transformFields(
  fields: Field[],
  blockMap: Map<string, Block>,
  packageName: string | undefined,
  userLabels: unknown[]
): Field[] {
  return fields.map((field) => {
    if (fieldIsBlockType(field)) {
      const transformedBlocks = field.blocks.map((block) => {
        if (!blockMap.has(block.slug)) {
          blockMap.set(block.slug, block);
        }

        return {
          ...block,
          admin: {
            ...block.admin,
            components: {
              ...block.admin?.components,
              ...getBlockAdminComponents(block, packageName, userLabels),
            },
          },
          fields: transformFields(block.fields, blockMap, packageName, userLabels),
        };
      });

      return {
        ...field,
        blocks: transformedBlocks,
        admin: {
          ...field.admin,
          components: {
            ...field.admin?.components,
            Field: getBlocksFieldWithPresetsPath(packageName),
          },
        },
      };
    }

    if (field.type === "tabs") {
      const tabsField = field as Extract<Field, { type: "tabs" }>;

      return {
        ...tabsField,
        tabs: tabsField.tabs.map((tab) => ({
          ...tab,
          fields: transformFields(tab.fields, blockMap, packageName, userLabels),
        })),
      };
    }

    if (fieldHasSubFields(field)) {
      return {
        ...field,
        fields: transformFields(
          (field as { fields: Field[] }).fields,
          blockMap,
          packageName,
          userLabels
        ),
      };
    }

    return field;
  });
}

function ownCopyOfFields(fields: Field[]): Field[] {
  return fields.map((field) => {
    const copy = { ...field } as Field & { fields?: Field[]; blocks?: Block[]; tabs?: Tab[] };
    if (copy.fields) copy.fields = ownCopyOfFields(copy.fields);
    if (copy.blocks) {
      copy.blocks = copy.blocks.map((block) => ({
        ...block,
        fields: ownCopyOfFields(block.fields),
      }));
    }
    if (copy.tabs) {
      copy.tabs = copy.tabs.map((tab) => ({ ...tab, fields: ownCopyOfFields(tab.fields) }));
    }
    return copy;
  });
}

function buildEffectivePresetTypes(
  blockMap: Map<string, Block>,
  overrides: PresetType[]
): ResolvedPresetType[] {
  const overrideMap = new Map(overrides.map((o) => [o.slug, o]));

  return Array.from(blockMap.values()).map((block) => ({
    slug: block.slug,
    label: overrideMap.get(block.slug)?.label ?? resolveBlockLabel(block),
    fields: ownCopyOfFields(overrideMap.get(block.slug)?.fields ?? block.fields),
  }));
}

const localeCodesOf = (localization: Config["localization"]): string[] | undefined =>
  localization
    ? localization.locales.map((locale) => (typeof locale === "string" ? locale : locale.code))
    : undefined;

const pageTemplatesCollectionsOf = ({
  guard,
  pageTemplates,
  collections,
  localization,
  mediaCollection,
}: {
  guard: Guard<never>;
  pageTemplates: PageTemplatesOptions | undefined;
  collections: CollectionConfig[];
  localization: Config["localization"];
  mediaCollection: string;
}): { collections: CollectionConfig[]; captured: Record<string, CapturedField[]> } => {
  if (!pageTemplates) return { collections: [], captured: {} };
  if (pageTemplates.overrides && "access" in pageTemplates.overrides) {
    throw new TypeError(
      "[presets] pageTemplates.overrides.access is not accepted: access comes from the access policy"
    );
  }
  const targets = pageTemplates.collections.map((target) => {
    const collection = collections.find(({ slug: candidate }) => candidate === target);
    if (!collection) {
      throw new TypeError(`[presets] pageTemplates.collections: no collection "${target}"`);
    }
    return collection;
  });
  const captured = Object.fromEntries(
    targets.map(({ slug, fields }) => [slug, capturedFieldsOf(fields, Boolean(localization))])
  );
  return {
    collections: [
      createPageTemplatesCollection({
        guard,
        options: pageTemplates,
        captured,
        localeCodes: localeCodesOf(localization),
        mediaCollection,
      }),
    ],
    captured,
  };
};

const pluginTranslations = {
  en: {
    presetsPlugin: {
      presetActions: {
        heading: "Save as Preset",
        presetName: "Preset name",
        setAsPresetAfterSave: "Set as preset after save",
        replaceBlockWithPreset: "Replace this block with preset after save",
        save: "Save",
        cancel: "Cancel",
        saveButton: "Save as Preset",
        errorEnterName: "Enter a preset name.",
        successSaved: 'Preset "{{name}}" saved.',
        errorFailed: "Failed to save preset",
      },
      applyPreset: {
        applyButton: "Apply Preset",
        errorInvalidPreset: "Invalid preset type.",
        errorNoData: "Preset has no data.",
        successApplied: 'Preset "{{name}}" applied.',
        errorApplyFailed: "Failed to apply preset structure.",
      },
      blocksDrawer: {
        noPresetsAvailable: "No presets available",
        addBlockTitle: "Add block",
        empty: "Empty",
        blank: "Start blank",
        blankHint: "Empty fields, default settings",
        presetsCount_one: "{{count}} preset",
        presetsCount_other: "{{count}} presets",
        presets: "Presets",
        preview: "Preview",
        searchPlaceholder: "Search for a block",
        imagePlaceholder: "Placeholder",
        presetPreview: "Preset Preview",
        successAddedWithPreset: "Added {{blockType}} with preset: {{name}}",
      },
      deletePreset: {
        heading: "Confirm deletion",
        body: 'You are about to delete the preset "{{name}}". Are you sure?',
        confirm: "Delete",
        confirming: "Deleting...",
        cancel: "Cancel",
        errorForbidden: 'You don\'t have permission to delete the preset "{{name}}".',
        errorFailed: 'The preset "{{name}}" could not be deleted. Try again.',
      },
      pageTemplates: {
        saveMenuItem: "Save as page template",
        saveHeading: "Save as page template",
        saveNote:
          "The template is taken from the last saved version. Unsaved changes are not included.",
        nameLabel: "Template name",
        overwriteLabel: "Or overwrite a template",
        overwriteNone: "New template",
        save: "Save template",
        saving: "Saving…",
        saved: "Saved page template {{name}}",
        saveFailed: "Couldn't save the page template: {{message}}",
        newMenuItem: "New from template",
        applied: "Started from template {{name}}",
        skipped_one: "{{count}} section was skipped: its block no longer exists",
        skipped_other: "{{count}} sections were skipped: their block no longer exists",
        wrongCollection: "This template belongs to another collection",
        loadFailed: "Couldn't load the page template",
      },
    },
  },
  es: {
    presetsPlugin: {
      presetActions: {
        heading: "Guardar como preset",
        presetName: "Nombre del preset",
        setAsPresetAfterSave: "Usar como preset después de guardar",
        replaceBlockWithPreset: "Reemplazar este bloque por el preset tras guardar",
        save: "Guardar",
        cancel: "Cancelar",
        saveButton: "Guardar como preset",
        errorEnterName: "Introduce un nombre para el preset.",
        successSaved: 'Preset "{{name}}" guardado.',
        errorFailed: "Error al guardar el preset",
      },
      applyPreset: {
        applyButton: "Aplicar Preset",
        errorInvalidPreset: "Tipo de preset inválido.",
        errorNoData: "El preset no tiene datos.",
        successApplied: 'Preset "{{name}}" aplicado.',
        errorApplyFailed: "Error al aplicar la estructura del preset.",
      },
      blocksDrawer: {
        noPresetsAvailable: "No hay presets disponibles",
        addBlockTitle: "Añadir bloque",
        empty: "Vacío",
        blank: "Empezar en blanco",
        blankHint: "Campos vacíos, ajustes por defecto",
        presetsCount_one: "{{count}} preset",
        presetsCount_other: "{{count}} presets",
        presets: "Presets",
        preview: "Vista previa",
        searchPlaceholder: "Buscar un bloque",
        imagePlaceholder: "Marcador de posición",
        presetPreview: "Vista previa del preset",
        successAddedWithPreset: "{{blockType}} añadido con preset: {{name}}",
      },
      deletePreset: {
        heading: "Confirmar eliminación",
        body: 'Estás a punto de eliminar el preset "{{name}}". ¿Estás seguro?',
        confirm: "Eliminar",
        confirming: "Eliminando...",
        cancel: "Cancelar",
        errorForbidden: 'No tienes permiso para eliminar el preset "{{name}}".',
        errorFailed: 'No se pudo eliminar el preset "{{name}}". Inténtalo de nuevo.',
      },
      pageTemplates: {
        saveMenuItem: "Guardar como plantilla de página",
        saveHeading: "Guardar como plantilla de página",
        saveNote:
          "La plantilla se toma de la última versión guardada. Los cambios sin guardar no se incluyen.",
        nameLabel: "Nombre de la plantilla",
        overwriteLabel: "O sobrescribir una plantilla",
        overwriteNone: "Plantilla nueva",
        save: "Guardar plantilla",
        saving: "Guardando…",
        saved: "Plantilla de página {{name}} guardada",
        saveFailed: "No se pudo guardar la plantilla de página: {{message}}",
        newMenuItem: "Nueva desde plantilla",
        applied: "Creada desde la plantilla {{name}}",
        skipped_one: "Se omitió {{count}} sección: su bloque ya no existe",
        skipped_other: "Se omitieron {{count}} secciones: su bloque ya no existe",
        wrongCollection: "Esta plantilla pertenece a otra colección",
        loadFailed: "No se pudo cargar la plantilla de página",
      },
    },
  },
};

export const presetsPlugin: (options: GuardedPluginOptions<PresetsPluginConfig, never>) => Plugin =
  createGuardedPlugin<PresetsPluginConfig, never>({
    name: "presets-plugin",
    capabilities: [],
    owns: ({ enabled = true, slug = DEFAULT_SLUG, pageTemplates }) => ({
      collections: enabled
        ? [slug, ...(pageTemplates ? [pageTemplates.slug ?? DEFAULT_PAGE_TEMPLATES_SLUG] : [])]
        : [],
    }),
    setup: ({ config: incomingConfig, options: config, guard }) => {
      const {
        enabled = true,
        slug = DEFAULT_SLUG,
        presetTypes = [],
        mediaCollection = "media",
        packageName,
      } = config;

      if (!enabled) {
        return incomingConfig;
      }
      if (config.overrides && "access" in config.overrides) {
        throw new TypeError(
          "[presets] overrides.access is not accepted: the presets collection's access comes from the access policy"
        );
      }

      guard.skill(PRESETS_SKILL);

      const blockMap = new Map<string, Block>();
      const userLabels: unknown[] = [];

      const transformedCollections = (incomingConfig.collections || []).map((collection) => ({
        ...collection,
        fields: transformFields(collection.fields, blockMap, packageName, userLabels),
      }));

      const transformedGlobals = (incomingConfig.globals || []).map((global) => ({
        ...global,
        fields: transformFields(global.fields, blockMap, packageName, userLabels),
      }));

      const userLabelDeps: Record<string, { path: string; type: "component" }> = {};
      for (const label of userLabels) {
        if (typeof label === "string") {
          userLabelDeps[`presetsUserLabel:${label}`] = {
            path: label,
            type: "component",
          };
        } else if (label && typeof label === "object") {
          const obj = label as { path?: string; exportName?: string };
          if (obj.path) {
            const key = obj.exportName ? `${obj.path}#${obj.exportName}` : obj.path;
            userLabelDeps[`presetsUserLabel:${key}`] = {
              path: key,
              type: "component",
            };
          }
        }
      }

      const effectivePresetTypes = buildEffectivePresetTypes(blockMap, presetTypes);

      const presetsCollection = createPresetsCollection(guard, config, effectivePresetTypes);

      const { collections: pageTemplatesCollections, captured } = pageTemplatesCollectionsOf({
        guard,
        pageTemplates: config.pageTemplates,
        collections: transformedCollections,
        localization: incomingConfig.localization,
        mediaCollection,
      });

      const pageTemplateComponentPath = (componentName: string) =>
        getPluginComponentPath(
          packageName,
          `components/pageTemplates/${componentName}`,
          componentName
        );
      const wiredCollections = transformedCollections.map((collection) =>
        Object.hasOwn(captured, collection.slug)
          ? withPageTemplateComponents(collection, pageTemplateComponentPath)
          : collection
      );

      const clientConfig: PresetsPluginClientConfig = {
        slug: slug as CollectionSlug,
        presetTypes: effectivePresetTypes.map((pt) => pt.slug),
        excludeKeys: ["id", "blockType", "blockName", "experiment"],
        mediaCollection,
        ...(config.pageTemplates && {
          pageTemplates: {
            slug: config.pageTemplates.slug ?? DEFAULT_PAGE_TEMPLATES_SLUG,
            collections: captured,
          },
        }),
      };

      // Merge translations with English fallback for unsupported languages
      const incomingTranslations = incomingConfig.i18n?.translations as
        | Record<string, object>
        | undefined;
      const mergedTranslations: Record<string, object> = {
        ...incomingTranslations,
      };
      const supportedLanguages = Object.keys(pluginTranslations);

      for (const [lang, translations] of Object.entries(pluginTranslations)) {
        mergedTranslations[lang] = {
          ...(mergedTranslations[lang] || {}),
          ...translations,
        };
      }

      for (const lang of Object.keys(mergedTranslations)) {
        if (!supportedLanguages.includes(lang)) {
          const existing = mergedTranslations[lang] as Record<string, unknown>;
          if (!existing?.presetsPlugin) {
            mergedTranslations[lang] = {
              ...existing,
              ...pluginTranslations.en,
            };
          }
        }
      }

      return {
        ...incomingConfig,
        custom: withBlockTemplates(
          incomingConfig.custom,
          createPresetBlockTemplates({
            excludeKeys: clientConfig.excludeKeys,
            mediaCollection,
            presetTypes: clientConfig.presetTypes,
            slug,
          })
        ),
        admin: {
          ...incomingConfig.admin,
          custom: {
            ...incomingConfig.admin?.custom,
            presetsPlugin: clientConfig,
          },
          dependencies: {
            ...incomingConfig.admin?.dependencies,
            ...userLabelDeps,
          },
        },
        i18n: {
          ...incomingConfig.i18n,
          translations: mergedTranslations,
        },
        collections: [...wiredCollections, presetsCollection, ...pageTemplatesCollections],
        globals: transformedGlobals,
      };
    },
  });
