import type { Route } from "./Route.types.js";

/**
 * Empty until `onInit` records the routes Payload's router answers instead; read it per request, never at config time.
 */
export class RouteCutOff {
  private cut: readonly Route[] = [];

  record(routes: readonly Route[]): void {
    this.cut = routes;
  }

  routes(): readonly Route[] {
    return this.cut;
  }
}
