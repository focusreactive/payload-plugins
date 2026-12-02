import type { PayloadRequest, SanitizedPermissions } from "payload";

import { createItems } from "../../topbar/items.js";
import type {
  ActionsModel,
  CreateEntry,
  CreateItem,
  QuickActionsSpec,
  WidgetState,
} from "../../types.js";
import { contextRoles, type KindContext, ready, settle, specLabel } from "../context.js";
import { canRead, visibleCollections } from "../shared.js";

export const actionItems = ({
  req,
  permissions,
  roles,
  entries,
}: {
  req: PayloadRequest;
  permissions: SanitizedPermissions | undefined;
  roles: string[];
  entries?: CreateEntry[];
}): CreateItem[] => {
  const visible = visibleCollections(req).map(({ slug }) => slug);
  return createItems({
    config: req.payload.config,
    permissions,
    roles,
    i18n: req.i18n as never,
    entries: entries ?? visible,
  }).filter((item) => visible.includes(item.slug) && canRead(permissions, item.slug));
};

export const loadActions = (
  ctx: KindContext,
  spec: QuickActionsSpec
): Promise<WidgetState<ActionsModel>> =>
  settle(ctx, { label: specLabel(ctx.req, spec, ctx.key) }, async () => {
    const items = actionItems({
      req: ctx.req,
      permissions: ctx.permissions,
      roles: contextRoles(ctx),
      entries: spec.collections ?? ctx.options.create?.collections,
    });
    return items.length > 0 ? ready({ items }) : { state: "empty" };
  });
