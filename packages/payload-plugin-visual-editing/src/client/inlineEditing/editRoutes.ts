import type { VeEditedField } from "../../shared/protocol.js";
import type { AdminForms } from "./adminForms.js";

import { editedFieldAddressOf } from "../../shared/veDocument.js";

import { findAdminWindow, isFramedByAdmin } from "../adminWindow.js";

export type EditRoutesDeps = {
  win: Window;
  holdsAnyForm(): boolean;
  adminForms?: AdminForms | null;
};

export type IsFinished = (field: VeEditedField) => boolean;

export interface EditRoutes {
  currentAdmin(): Window | null;
  pin(field: VeEditedField): void;
  releaseFinished(isFinished: IsFinished): void;
  formOf(field: VeEditedField): Window | null;
  proxyOf(field: VeEditedField): Window | null;
  drawerOf(field: VeEditedField): Window | null;
}

type Route = { form: Window | null; proxy: Window | null };

type PinnedRoute = Route & { field: VeEditedField };

const NO_ADMIN: Route = { form: null, proxy: null };

export function createEditRoutes({
  adminForms = null,
  holdsAnyForm,
  win,
}: EditRoutesDeps): EditRoutes {
  const pinnedRoutes = new Map<string, PinnedRoute>();

  const currentAdmin = (): Window | null => {
    const adminWindow = findAdminWindow(win);
    if (!adminWindow) return null;
    const isTold = isFramedByAdmin(win) || holdsAnyForm() || Boolean(adminForms?.isKnown());
    return isTold ? adminWindow : null;
  };

  const newRouteOf = (field: VeEditedField): Route => {
    const adminWindow = currentAdmin();
    if (!adminWindow) return NO_ADMIN;
    const route = adminForms?.routeOf(field) ?? "unknown";
    return route === "form" || route === "unknown"
      ? { form: adminWindow, proxy: null }
      : { form: null, proxy: adminWindow };
  };

  const routeOf = (field: VeEditedField): Route => {
    const pinned = pinnedRoutes.get(editedFieldAddressOf(field));
    if (!pinned) return newRouteOf(field);
    const adminWindow = currentAdmin();
    return {
      form: pinned.form && pinned.form === adminWindow ? pinned.form : null,
      proxy: pinned.proxy && pinned.proxy === adminWindow ? pinned.proxy : null,
    };
  };

  const formOf = (field: VeEditedField): Window | null => routeOf(field).form;

  return {
    currentAdmin,
    drawerOf(field) {
      return isFramedByAdmin(win) ? formOf(field) : null;
    },
    formOf,
    pin(field) {
      pinnedRoutes.set(editedFieldAddressOf(field), { ...newRouteOf(field), field });
    },
    proxyOf: (field) => routeOf(field).proxy,
    releaseFinished(isFinished) {
      for (const [address, pinned] of pinnedRoutes) {
        if (isFinished(pinned.field)) pinnedRoutes.delete(address);
      }
    },
  };
}
