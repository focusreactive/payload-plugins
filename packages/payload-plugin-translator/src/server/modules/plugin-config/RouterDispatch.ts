import type { Config, Endpoint } from "payload";

import { TranslatorConfigError } from "../../../core/errors/index.js";

import { RouteCutOff } from "./RouteCutOff.js";
import { dispatchClashMessage, routerDispatchClashes } from "./routerDispatchClash.js";
import type { DispatchClash, OwnedRoute } from "./routerDispatchClash.types.js";

const NOT_COMPARED =
  "payload-plugin-translator: host endpoints were not compared with the plugin's routes: Payload's path matcher could not be loaded.";

export type ComponentsNeedingText = (modules: readonly string[]) => string;

/**
 * Plugins listed after this one can still add a collection, so a clash the config-time check misses is caught at `onInit`.
 */
export class RouterDispatch {
  readonly routeCutOff = new RouteCutOff();

  private readonly owners = new Map<Endpoint, OwnedRoute["owner"]>();

  private readonly basePath: string;

  private readonly componentsNeedingText: ComponentsNeedingText;

  constructor(basePath: string, componentsNeedingText: ComponentsNeedingText) {
    this.basePath = basePath;
    this.componentsNeedingText = componentsNeedingText;
  }

  componentsNeedingRouteText(endpoint: Endpoint): string {
    const owner = this.owners.get(endpoint);
    return owner ? this.componentsNeedingText([owner.module]) : "";
  }

  own(endpoint: Endpoint, owner: OwnedRoute["owner"]): void {
    this.owners.set(endpoint, owner);
  }

  refuseAClash(registered: readonly Endpoint[], slugs: readonly string[]): void {
    const [clash] = routerDispatchClashes(this.owned(registered), this.basePath, slugs);
    if (clash) throw new TranslatorConfigError(this.messageOf(clash));
  }

  /**
   * Never throws: Payload 3.90 `getPayload` rethrows an `onInit` error once, then boots again with `onInit` disabled.
   */
  cutOffAtInit(config: Config, registered: readonly Endpoint[], hostWasCompared: boolean): void {
    const owned = this.owned(registered);
    const earlier = config.onInit;
    config.onInit = async (payload) => {
      if (!hostWasCompared) payload.logger.warn(NOT_COMPARED);
      const clashes = routerDispatchClashes(
        owned,
        this.basePath,
        Object.keys(payload.collections ?? {})
      );
      this.routeCutOff.record(clashes.flatMap((clash) => clash.routes));
      for (const clash of clashes) {
        payload.logger.error(this.messageOf(clash));
      }
      await earlier?.(payload);
    };
  }

  private messageOf(clash: DispatchClash): string {
    return dispatchClashMessage(clash, this.basePath, this.componentsNeedingText(clash.modules));
  }

  private owned(endpoints: readonly Endpoint[]): OwnedRoute[] {
    return endpoints.flatMap((endpoint) => {
      const owner = this.owners.get(endpoint);
      return owner ? [{ method: endpoint.method, path: endpoint.path, owner }] : [];
    });
  }
}
