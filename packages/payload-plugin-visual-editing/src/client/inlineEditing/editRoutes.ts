import type { EndpointCaller } from "../../shared/endpointCaller.js";
import type { MediaApi } from "../../shared/mediaApi.js";
import type { VeEditedField } from "../../shared/protocol.js";
import type { AdminEditChannel } from "./adminEditChannel.js";
import type { AdminFormRoute, AdminForms } from "./adminForms.js";

import { directEndpointCaller } from "../../shared/endpointCaller.js";
import { payloadMediaApi } from "../../shared/mediaApi.js";
import { editedFieldAddressOf } from "../../shared/veDocument.js";

import { findAdminWindow, isFramedByAdmin } from "../adminWindow.js";

export interface Endpoints {
  readonly ofThePage: EndpointCaller;
  readonly mediaApiOfThePage: MediaApi;
  throughTheAdmin(adminWindow: Window): EndpointCaller;
  mediaApiThroughTheAdmin(adminWindow: Window): MediaApi;
  mediaApiOfTheForm(adminWindow: Window): MediaApi;
}

export const endpointsOf = (
  channel: AdminEditChannel,
  payloadApi: () => string,
  win: Window
): Endpoints => ({
  mediaApiOfTheForm: channel.mediaApiOf,
  mediaApiOfThePage: payloadMediaApi(payloadApi, win),
  mediaApiThroughTheAdmin: channel.endpointMediaApiOf,
  ofThePage: directEndpointCaller(payloadApi, win),
  throughTheAdmin: channel.endpointOf,
});

export const isRoutedToTheForm = (route: AdminFormRoute): boolean =>
  route === "form" || route === "unknown";

export type EditRoutesDeps = {
  win: Window;
  holdsAnyForm(): boolean;
  endpoints: Endpoints;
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
  endpointOf(field: VeEditedField): EndpointCaller;
  mediaApiOf(field: VeEditedField): MediaApi;
  endpointOfDocuments(hasTheAdminHadItsTurn: boolean): EndpointCaller | null;
}

type Route = { form: Window | null; proxy: Window | null };

type PinnedRoute = Route & { field: VeEditedField };

const NO_ADMIN: Route = { form: null, proxy: null };

export function createEditRoutes({
  adminForms = null,
  endpoints,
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
    return isRoutedToTheForm(adminForms?.routeOf(field) ?? "unknown")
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

  const proxyOf = (field: VeEditedField): Window | null => routeOf(field).proxy;

  return {
    currentAdmin,
    drawerOf(field) {
      return isFramedByAdmin(win) ? formOf(field) : null;
    },
    endpointOf(field) {
      const proxy = proxyOf(field);
      return proxy ? endpoints.throughTheAdmin(proxy) : endpoints.ofThePage;
    },
    endpointOfDocuments(hasTheAdminHadItsTurn) {
      const adminWindow = currentAdmin();
      if (adminWindow) {
        return adminForms?.isKnown() ? endpoints.throughTheAdmin(adminWindow) : null;
      }
      const mayStillBeTold = findAdminWindow(win) !== null && !hasTheAdminHadItsTurn;
      return mayStillBeTold ? null : endpoints.ofThePage;
    },
    formOf,
    mediaApiOf(field) {
      const form = formOf(field);
      if (form) return endpoints.mediaApiOfTheForm(form);
      const proxy = proxyOf(field);
      return proxy ? endpoints.mediaApiThroughTheAdmin(proxy) : endpoints.mediaApiOfThePage;
    },
    pin(field) {
      pinnedRoutes.set(editedFieldAddressOf(field), { ...newRouteOf(field), field });
    },
    proxyOf,
    releaseFinished(isFinished) {
      for (const [address, pinned] of pinnedRoutes) {
        if (isFinished(pinned.field)) pinnedRoutes.delete(address);
      }
    },
  };
}
