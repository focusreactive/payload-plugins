import { headers as getHeaders } from "next/headers";
import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import type { Payload, PayloadRequest } from "payload";

import type { GuardedTargetSource } from "../../../../types/GuardedTargetSource.types.js";
import { holdsGateInPanel } from "../../../../server/shared/access/panelGate.js";
import type { PanelCollaborators } from "../../../../server/shared/access/PanelCollaborators.types.js";
import { livePanel } from "../../../../server/shared/access/livePanel.js";

type GuardedTargetProps = GuardedTargetSource & {
  readonly payload: Payload;
  readonly i18n?: PayloadRequest["i18n"];
  readonly cellData?: unknown;
  readonly rowData?: unknown;
  readonly [payloadProp: string]: unknown;
};

export default async function GuardedTargetServer(
  { target, gate, props, ...fromPayload }: GuardedTargetProps,
  collaborators: PanelCollaborators = livePanel
) {
  const { payload, i18n, cellData, rowData } = fromPayload;
  const holds = await holdsGateInPanel(
    gate,
    { headers: await getHeaders(), payload, i18n },
    collaborators
  );
  if (!holds) return null;

  return RenderServerComponent({
    Component: target,
    importMap: payload.importMap,
    serverProps: { ...fromPayload, ...props },
    clientProps: {
      ...props,
      ...(cellData === undefined ? {} : { cellData }),
      ...(rowData === undefined ? {} : { rowData }),
    },
  });
}
