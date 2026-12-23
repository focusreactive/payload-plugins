"use client";

// Admin components
export { PresetAdminComponentPreview } from "./components/PresetAdminComponentPreview";
export { PresetAdminComponentCell } from "./components/PresetAdminComponentCell";
export { PresetAdminComponentCellWrapper } from "./components/PresetAdminComponentCellWrapper";

// Preset action buttons (presetActions folder)
export { SaveAsPresetCore } from "./components/presetActions/index";
export { BlockLabelWithPresets } from "./components/presetActions/index";

// Custom BlocksField with presets integration (blocksDrawer folder)
export { BlocksFieldWithPresets } from "./components/blocksDrawer/index";
export { BlockSelectorWithPresets } from "./components/blocksDrawer/index";
export { BeforeOpenDrawerProvider, useBeforeOpenDrawer } from "./components/blocksDrawer/index";
export type { BeforeOpenDrawerFn, BeforeOpenDrawerInfo } from "./components/blocksDrawer/index";

// Shared components
export { EmptyPlaceholder, DefaultBlockImage } from "./components/shared/index";
export type { Preset, MediaData } from "./components/shared/index";

// Hook for accessing plugin config
export { usePresetsConfig } from "./components/usePresetsConfig";

// Utilities
export { getParentPath, getPresetTypeFromPath } from "./components/utils";

export { NewFromPageTemplate } from "./components/pageTemplates/NewFromPageTemplate";
export { SaveAsPageTemplate } from "./components/pageTemplates/SaveAsPageTemplate";
