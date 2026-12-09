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

const openInANewTab = (win: Window, url: string) => {
  const opened = win.open(url, "_blank");
  if (opened) opened.opener = null;
  return opened;
};

export const buildOverlayClickHandler =
  (ctx: OverlayClickContext, win: Window = window) =>
  (event: MouseEvent) => {
    if (ctx.opensInANewTab?.()) {
      const opened = openInANewTab(win, adminUrlIn(ctx.adminOrigin, ctx.href));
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

    openInANewTab(win, adminUrlIn(ctx.adminOrigin, ctx.href));
  };
