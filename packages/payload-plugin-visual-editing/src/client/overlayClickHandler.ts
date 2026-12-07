import type { VeIdentity } from "../shared/shared.js";

import { adminUrlIn } from "../shared/buildAdminEditUrl.js";
import { VE_MESSAGE_TYPE } from "../shared/protocol.js";
import type { VeOpenFieldMessage } from "../shared/protocol.js";
import { veIdentityOf } from "../shared/shared.js";
import { findAdminWindow } from "./adminWindow.js";

export type OverlayClickContext = VeIdentity & {
  href: string;
  adminOrigin: string;
  locale?: string;
  opensInANewTab?: () => boolean;
};

export const buildOverlayClickHandler =
  (ctx: OverlayClickContext, win: Window = window) =>
  (event: MouseEvent) => {
    if (ctx.opensInANewTab?.()) {
      const opened = win.open(adminUrlIn(ctx.adminOrigin, ctx.href), "_blank");
      if (opened) event.preventDefault?.();
      return;
    }
    event.preventDefault?.();

    const message: VeOpenFieldMessage = {
      type: VE_MESSAGE_TYPE,
      ...veIdentityOf(ctx),
    };

    const adminWindow = findAdminWindow(win);
    if (adminWindow) {
      adminWindow.postMessage(message, ctx.adminOrigin || win.location.origin);
      return;
    }

    win.open(adminUrlIn(ctx.adminOrigin, ctx.href), "_blank");
  };
