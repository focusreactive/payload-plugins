import type { Payload, PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";

import { isNavigationSignal } from "./askGate.js";
import { holdsGate } from "./holdsGate.js";
import { memoised } from "./memoised.js";
import type { PanelCollaborators } from "./PanelCollaborators.types.js";
import { panelPrincipal } from "./panelPrincipal.js";
import { panelRequest } from "./panelRequest.js";

type Panel = { headers: Headers; payload: Payload; i18n?: PayloadRequest["i18n"] };

async function ask(
  gate: TranslatorGate,
  panel: Panel,
  collaborators: PanelCollaborators
): Promise<boolean> {
  try {
    const user = await panelPrincipal(panel, collaborators);
    if (!user) return false;
    return await holdsGate(gate, await panelRequest(user, panel, collaborators));
  } catch (error) {
    if (isNavigationSignal(error)) throw error;
    console.error(
      "[TranslateKit] The panel could not build a request for a gate; refusing:",
      error
    );
    return false;
  }
}

export function holdsGateInPanel(
  gate: TranslatorGate,
  panel: Panel,
  collaborators: PanelCollaborators
): Promise<boolean> {
  return memoised(collaborators.scope, gate, () => ask(gate, panel, collaborators));
}
