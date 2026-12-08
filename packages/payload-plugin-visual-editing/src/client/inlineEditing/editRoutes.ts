import type { EndpointCaller } from "../../shared/endpointCaller.js";
import type { MediaApi } from "../../shared/mediaApi.js";
import type {
  VeDocument,
  VeEditedField,
  VePickedMedia,
  VePickMediaMessage,
  VeRichTextStateRequestMessage,
} from "../../shared/protocol.js";
import type { RowExecutor } from "../rows/rowExecutor.js";
import type {
  AdminAnswers,
  AdminEditChannel,
  AnsweredRichText,
  VeToldOfAnEdit,
} from "./adminEditChannel.js";
import type { AdminFormRoute, AdminForms } from "./adminForms.js";

import { directEndpointCaller } from "../../shared/endpointCaller.js";
import { payloadMediaApi } from "../../shared/mediaApi.js";
import { VE_DOCUMENT_WRITTEN_TYPE } from "../../shared/protocol.js";
import { editedFieldAddressOf, veDocumentOf } from "../../shared/veDocument.js";

import { findAdminWindow, isFramedByAdmin } from "../adminWindow.js";
import { endpointRowExecutor } from "../rows/endpointRowExecutor.js";

export interface AdminOfThePage {
  readonly endpoint: EndpointCaller;
  readonly endpointMediaApi: MediaApi;
  readonly formMediaApi: MediaApi;
  readonly rows: RowExecutor;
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
    rows: channel.rowsOf(adminWindow),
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
  editsOtherDocuments?(): boolean;
  onEdited?(): void;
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
  rowExecutorOf(document: VeDocument, hasTheAdminHadItsTurn: boolean): RowExecutor | null;
  endpointOfDocuments(hasTheAdminHadItsTurn: boolean): EndpointCaller | null;
}

type Route = { form: Window | null; proxy: Window | null };

type PinnedRoute = Route & { field: VeEditedField };

const NO_ADMIN: Route = { form: null, proxy: null };

const noTemplatesKnown = (): Promise<null> => Promise.resolve(null);

export function createEditRoutes({
  adminForms = null,
  editsOtherDocuments = () => true,
  endpoints,
  onEdited = () => undefined,
  holdsAnyForm,
  win,
}: EditRoutesDeps): EditRoutes {
  const pinnedRoutes = new Map<string, PinnedRoute>();
  const rowsOfThePage = endpointRowExecutor(endpoints.ofThePage, () => onEdited());
  const rowsOfAdmins = new WeakMap<Window, RowExecutor>();

  const rowsThroughTheAdmin = (adminWindow: Window): RowExecutor => {
    const known = rowsOfAdmins.get(adminWindow);
    if (known) return known;
    const admin = endpoints.adminAt(adminWindow);
    const executor = endpointRowExecutor(admin.endpoint, ({ locale, ...field }) =>
      admin.tell({
        ...veDocumentOf(field),
        ...(locale !== undefined && { locale }),
        type: VE_DOCUMENT_WRITTEN_TYPE,
      })
    );
    rowsOfAdmins.set(adminWindow, executor);
    return executor;
  };

  const currentAdmin = (): Window | null => {
    const adminWindow = findAdminWindow(win);
    if (!adminWindow || adminForms?.hasGoneSilent()) return null;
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
    rowExecutorOf(document, hasTheAdminHadItsTurn) {
      const adminWindow = currentAdmin();
      if (!adminWindow) {
        const mayStillBeTold = findAdminWindow(win) !== null && !hasTheAdminHadItsTurn;
        return !mayStillBeTold && editsOtherDocuments() ? rowsOfThePage : null;
      }
      if (!adminForms?.supports("rows")) return null;
      const route = adminForms.routeOf(document);
      if (route === "endpoint") {
        const isOffered = adminForms.supports("row-endpoints") && editsOtherDocuments();
        return isOffered ? rowsThroughTheAdmin(adminWindow) : null;
      }
      if (route !== "form") return null;
      const { rows } = endpoints.adminAt(adminWindow);
      return adminForms.supports("templates") ? rows : { ...rows, templatesOf: noTemplatesKnown };
    },
    releaseFinished(isFinished) {
      for (const [address, pinned] of pinnedRoutes) {
        if (isFinished(pinned.field)) pinnedRoutes.delete(address);
      }
    },
    senderOf,
  };
}
