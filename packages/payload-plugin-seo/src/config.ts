import { PLUGIN_NAME } from "./constants";
import type { ResolvedSeoThresholds, SeoPluginOptions } from "./types/config";

interface PluginState {
  config: SeoPluginOptions;
  thresholds: ResolvedSeoThresholds;
}

let pluginState: PluginState | null = null;

function getPluginState(): PluginState {
  if (!pluginState) throw new Error(`[${PLUGIN_NAME}] config accessed before initialization`);

  return pluginState;
}

export function setPluginConfig(config: SeoPluginOptions, thresholds: ResolvedSeoThresholds): void {
  pluginState = { config, thresholds };
}

export function getPluginConfig(): SeoPluginOptions {
  return getPluginState().config;
}

export function getResolvedThresholds(): ResolvedSeoThresholds {
  return getPluginState().thresholds;
}
