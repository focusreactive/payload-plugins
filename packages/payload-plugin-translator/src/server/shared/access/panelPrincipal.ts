import type { AuthStrategyResult, Payload } from "payload";

import { memoised } from "./memoised";
import type { PanelCollaborators } from "./PanelCollaborators.types";

const PRINCIPAL = Symbol("panel principal");

export type PanelPrincipal = AuthStrategyResult["user"];

export function panelPrincipal(
  panel: { headers: Headers; payload: Payload },
  { scope, authenticate }: PanelCollaborators
): Promise<PanelPrincipal> {
  return memoised(scope, PRINCIPAL, async () => {
    const { user } = await authenticate({
      headers: panel.headers,
      payload: panel.payload,
      canSetHeaders: false,
    });
    return user;
  });
}
