import type { Config, Endpoint } from "payload";

import { TranslatorConfigError } from "../../../core/errors/index.js";

import { RouteCutOff } from "./RouteCutOff.js";
import { dispatchClashMessage, routerDispatchClashes } from "./routerDispatchClash.js";
import type { OwnedRoute } from "./routerDispatchClash.types.js";

const NOT_COMPARED =
  "payload-plugin-translator: host endpoints were not compared with the plugin's routes: Payload's path matcher could not be loaded.";

/**
 * Plugins listed after this one can still add a collection, so a clash the config-time check misses is caught at `onInit`.
 */
export class RouterDispatch {
  readonly routeCutOff = new RouteCutOff();

  private readonly owners = new Map<Endpoint, OwnedRoute["owner"]>();

  private readonly basePath: string;

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  own(endpoint: Endpoint, owner: OwnedRoute["owner"]): void {
    this.owners.set(endpoint, owner);
  }

  refuseAClash(registered: readonly Endpoint[], slugs: readonly string[]): void {
    const [clash] = routerDispatchClashes(this.owned(registered), this.basePath, slugs);
    if (clash) throw new TranslatorConfigError(dispatchClashMessage(clash, this.basePath));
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
        payload.logger.error(dispatchClashMessage(clash, this.basePath));
      }
      await earlier?.(payload);
    };
  }

  private owned(endpoints: readonly Endpoint[]): OwnedRoute[] {
    return endpoints.flatMap((endpoint) => {
      const owner = this.owners.get(endpoint);
      return owner ? [{ method: endpoint.method, path: endpoint.path, owner }] : [];
    });
  }
}
