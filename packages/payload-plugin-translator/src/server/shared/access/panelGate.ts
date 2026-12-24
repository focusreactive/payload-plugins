import type { Payload, PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types";

import { isNavigationSignal } from "./askGate";
import { holdsGate } from "./holdsGate";
import { memoised } from "./memoised";
import type { PanelCollaborators } from "./PanelCollaborators.types";
import { panelPrincipal } from "./panelPrincipal";
import { panelRequest } from "./panelRequest";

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
