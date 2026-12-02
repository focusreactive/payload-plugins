import type { EndpointCaller } from "../../shared/endpointCaller.js";
import type { MediaApi } from "../../shared/mediaApi.js";
import type {
  VeEditedField,
  VePickedMedia,
  VePickMediaMessage,
  VeRichTextStateRequestMessage,
} from "../../shared/protocol.js";
import type {
  AdminAnswers,
  AdminEditChannel,
  AnsweredRichText,
  VeToldOfAnEdit,
} from "./adminEditChannel.js";
import type { AdminFormRoute, AdminForms } from "./adminForms.js";

import { directEndpointCaller } from "../../shared/endpointCaller.js";
import { payloadMediaApi } from "../../shared/mediaApi.js";
import { editedFieldAddressOf } from "../../shared/veDocument.js";

import { findAdminWindow, isFramedByAdmin } from "../adminWindow.js";

export interface AdminOfThePage {
  readonly endpoint: EndpointCaller;
  readonly endpointMediaApi: MediaApi;
  readonly formMediaApi: MediaApi;
  tell(message: VeToldOfAnEdit): void;
  pickMedia(request: VePickMediaMessage, answers: AdminAnswers<VePickedMedia>): boolean;
  askForTheState(
    request: VeRichTextStateRequestMessage,
    answers: AdminAnswers<AnsweredRichText>
  ): void;
}

export interface Endpoints {
  readonly ofThePage: EndpointCaller;
  readonly mediaApiOfThePage: MediaApi;
  adminAt(adminWindow: Window): AdminOfThePage;
}

/**
 * A page inside the Live Preview frame never calls the API of Payload itself: the browser may
 * refuse a cross-site call (a protected preview deployment answers it with a redirect, and the
 * page carries no session cookie of the API), while the admin, on the origin of the API, is
 * signed in. It asks the admin window that frames it, and calls itself only when nothing frames it.
 */
const relayedThroughTheFrame = <Api extends object>(
  win: Window,
  direct: Api,
  through: (adminWindow: Window) => Api
): Api =>
  new Proxy(direct, {
    get(target, property) {
      const frame = isFramedByAdmin(win) ? findAdminWindow(win) : null;
      return Reflect.get(frame ? through(frame) : target, property);
    },
  });

export const endpointsOf = (
  channel: AdminEditChannel,
  payloadApi: () => string,
  win: Window
): Endpoints => ({
  adminAt: (adminWindow) => ({
    askForTheState: (request, answers) => channel.richTextStates.ask(adminWindow, request, answers),
    endpoint: channel.endpointOf(adminWindow),
    endpointMediaApi: channel.endpointMediaApiOf(adminWindow),
    formMediaApi: channel.mediaApiOf(adminWindow),
    pickMedia(request, answers) {
      if (channel.mediaPicks.isAsked(request, adminWindow)) return false;
      channel.mediaPicks.ask(adminWindow, request, answers);
      return true;
    },
    tell: (message) => channel.tell(adminWindow, message),
  }),
  mediaApiOfThePage: relayedThroughTheFrame(
    win,
    payloadMediaApi(payloadApi, win),
    channel.endpointMediaApiOf
  ),
  ofThePage: relayedThroughTheFrame(win, directEndpointCaller(payloadApi, win), channel.endpointOf),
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

export type EndpointOfAnEdit = { caller: EndpointCaller; admin: AdminOfThePage | null };

export interface EditSender {
  form(): AdminOfThePage | null;
  endpoint(): EndpointOfAnEdit;
  mediaApi(): MediaApi;
}

export interface EditRoutes {
  currentAdmin(): Window | null;
  pin(field: VeEditedField): void;
  releaseFinished(isFinished: IsFinished): void;
  senderOf(field: VeEditedField): EditSender;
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

  const adminOrNone = (adminWindow: Window | null): AdminOfThePage | null =>
    adminWindow ? endpoints.adminAt(adminWindow) : null;

  const senderOf = (field: VeEditedField): EditSender => {
    const form = () => adminOrNone(routeOf(field).form);
    return {
      endpoint() {
        const admin = adminOrNone(routeOf(field).proxy);
        return { admin, caller: admin ? admin.endpoint : endpoints.ofThePage };
      },
      form,
      mediaApi() {
        const { form: formWindow, proxy } = routeOf(field);
        if (formWindow) return endpoints.adminAt(formWindow).formMediaApi;
        return proxy ? endpoints.adminAt(proxy).endpointMediaApi : endpoints.mediaApiOfThePage;
      },
    };
  };

  return {
    currentAdmin,
    endpointOfDocuments(hasTheAdminHadItsTurn) {
      const adminWindow = currentAdmin();
      if (adminWindow) {
        return adminForms?.isKnown() ? endpoints.adminAt(adminWindow).endpoint : null;
      }
      const mayStillBeTold = findAdminWindow(win) !== null && !hasTheAdminHadItsTurn;
      return mayStillBeTold ? null : endpoints.ofThePage;
    },
    pin(field) {
      pinnedRoutes.set(editedFieldAddressOf(field), { ...newRouteOf(field), field });
    },
    releaseFinished(isFinished) {
      for (const [address, pinned] of pinnedRoutes) {
        if (isFinished(pinned.field)) pinnedRoutes.delete(address);
      }
    },
    senderOf,
  };
}
