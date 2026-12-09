import { describe, expect, it } from "vitest";

import type { AdminFormRoute, AdminForms } from "../../src/client/inlineEditing/adminForms";
import type { EditRoutes, EditRoutesDeps } from "../../src/client/inlineEditing/editRoutes";
import type { VeDocument, VeEditedField, VeRowOptions } from "../../src/shared/protocol";
import type { EndpointsInMemory } from "../support/endpoints";

import { createEditRoutes } from "../../src/client/inlineEditing/editRoutes";
import {
  VE_DOCUMENT_WRITTEN_TYPE,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../src/shared/protocol";

import { endpointsInMemory } from "../support/endpoints";

const TITLE = { collectionSlug: "page", docId: "1", key: "title", kind: "collection" } as const;

const BODY = { ...TITLE, key: "body" };

type PageWindow = { parent: unknown; opener: unknown };

const adminWindow = () => ({ closed: false }) as unknown as Window;

const pageOpenedBy = (opener: Window | null): PageWindow => {
  const page: PageWindow = { opener, parent: null };
  page.parent = page;
  return page;
};

const pageOfItsOwn = () => pageOpenedBy(null);

const framedPage = (admin: Window): PageWindow => ({ opener: null, parent: admin });

const windowsOf = (routes: EditRoutes, endpoints: EndpointsInMemory) => ({
  ...routes,
  formOf: (field: VeEditedField) => endpoints.windowOf(routes.senderOf(field).form()),
  proxyOf: (field: VeEditedField) => endpoints.windowOf(routes.senderOf(field).endpoint().admin),
});

const routesWith = (deps: Omit<EditRoutesDeps, "endpoints">, endpoints = endpointsInMemory()) =>
  windowsOf(createEditRoutes({ ...deps, endpoints }), endpoints);

const routesOf = (page: PageWindow, holdsAnyForm = () => false, endpoints = endpointsInMemory()) =>
  routesWith({ holdsAnyForm, win: page as unknown as Window }, endpoints);

const isTitle = (field: { key: string }) => field.key === TITLE.key;

const toldForms = (
  routeOf: (document: VeDocument) => AdminFormRoute,
  supportsRows = false
): AdminForms => ({
  dispose: () => undefined,
  hasGoneSilent: () => false,
  isKnown: () => true,
  onTold: () => () => undefined,
  routeOf,
  supports: () => supportsRows,
  takesEdits: () => null,
});

const headerThroughTheEndpoint = (document: VeDocument): AdminFormRoute =>
  document.collectionSlug === "header" ? "endpoint" : "form";

describe("the routes of the edits of a page", () => {
  describe("the admin a new edit goes to", () => {
    it("is the window that frames the page", () => {
      const admin = adminWindow();

      expect(routesOf(framedPage(admin)).currentAdmin()).toBe(admin);
    });

    it("is none for a page of its own", () => {
      expect(routesOf(pageOfItsOwn()).currentAdmin()).toBeNull();
    });

    it("is none for a pop-up whose admin went silent, though the page still holds the values of its form, so the edit is saved through the page's own endpoint", () => {
      const routes = createEditRoutes({
        adminForms: {
          ...toldForms(() => "unknown"),
          hasGoneSilent: () => true,
          isKnown: () => false,
        },
        endpoints: endpointsInMemory(),
        holdsAnyForm: () => true,
        win: pageOpenedBy(adminWindow()) as unknown as Window,
      });

      expect(routes.currentAdmin()).toBeNull();
      expect(routes.senderOf(TITLE).form()).toBeNull();
      expect(routes.rowExecutorOf(TITLE, true)).not.toBeNull();
    });

    it("is the window that opened the page only once it told of a form", () => {
      const admin = adminWindow();
      let holdsAnyForm = false;
      const routes = routesOf(pageOpenedBy(admin), () => holdsAnyForm);
      expect(routes.currentAdmin()).toBeNull();

      holdsAnyForm = true;

      expect(routes.currentAdmin()).toBe(admin);
    });

    it("is none once the window that opened the page is closed", () => {
      const admin = { closed: true } as unknown as Window;

      expect(routesOf(pageOpenedBy(admin), () => true).currentAdmin()).toBeNull();
    });
  });

  describe("an edit", () => {
    it("of a field that began no edit goes where a new edit goes", () => {
      const admin = adminWindow();

      expect(routesOf(framedPage(admin)).formOf(TITLE)).toBe(admin);
    });

    it("begun through the endpoint stays there once the admin told of a form", () => {
      let holdsAnyForm = false;
      const routes = routesOf(pageOpenedBy(adminWindow()), () => holdsAnyForm);
      routes.pin(TITLE);

      holdsAnyForm = true;

      expect(routes.formOf(TITLE)).toBeNull();
      expect(routes.formOf(BODY)).not.toBeNull();
    });

    it("begun in the admin goes to the endpoint once that window is replaced", () => {
      const page = framedPage(adminWindow());
      const routes = routesOf(page);
      routes.pin(TITLE);

      page.parent = adminWindow();

      expect(routes.formOf(TITLE)).toBeNull();
    });

    it("begun in the admin goes to the endpoint once that window is closed", () => {
      const admin = adminWindow();
      const routes = routesOf(pageOpenedBy(admin), () => true);
      routes.pin(TITLE);

      Object.assign(admin, { closed: true });

      expect(routes.formOf(TITLE)).toBeNull();
    });

    it("takes the route of the moment it begins again", () => {
      let holdsAnyForm = false;
      const admin = adminWindow();
      const routes = routesOf(pageOpenedBy(admin), () => holdsAnyForm);
      routes.pin(TITLE);
      holdsAnyForm = true;

      routes.pin(TITLE);

      expect(routes.formOf(TITLE)).toBe(admin);
    });
  });

  describe("releasing the routes of finished edits", () => {
    it("lets a finished edit go where a new edit goes", () => {
      let holdsAnyForm = false;
      const admin = adminWindow();
      const routes = routesOf(pageOpenedBy(admin), () => holdsAnyForm);
      routes.pin(TITLE);
      holdsAnyForm = true;

      routes.releaseFinished(isTitle);

      expect(routes.formOf(TITLE)).toBe(admin);
    });

    it("keeps the route of an edit that is not finished", () => {
      let holdsAnyForm = false;
      const routes = routesOf(pageOpenedBy(adminWindow()), () => holdsAnyForm);
      routes.pin(TITLE);
      routes.pin(BODY);
      holdsAnyForm = true;

      routes.releaseFinished(isTitle);

      expect(routes.formOf(BODY)).toBeNull();
    });
  });

  describe("the media of the form of the admin", () => {
    it("are listed through the window that frames the page, as the edit began with it", () => {
      const endpoints = endpointsInMemory();
      const admin = adminWindow();
      const page = framedPage(admin);
      const routes = routesOf(page, () => false, endpoints);
      routes.pin(TITLE);

      expect(routes.senderOf(TITLE).mediaApi()).toBe(endpoints.adminAt(admin).formMediaApi);

      page.parent = adminWindow();

      expect(routes.senderOf(TITLE).mediaApi()).toBe(endpoints.mediaApiOfThePage);
    });

    it("are listed through the admin that opened the window, as in the frame", () => {
      const endpoints = endpointsInMemory();
      const admin = adminWindow();
      const routes = routesOf(pageOpenedBy(admin), () => true, endpoints);
      routes.pin(TITLE);

      expect(routes.senderOf(TITLE).mediaApi()).toBe(endpoints.adminAt(admin).formMediaApi);
    });
  });

  describe("next to an admin that told which forms are open", () => {
    const HEADER_LABEL = {
      collectionSlug: "header",
      docId: "3",
      key: "label",
      kind: "collection",
    } as const;

    const routesTold = (page: PageWindow, forms: AdminForms) =>
      routesWith({ adminForms: forms, holdsAnyForm: () => false, win: page as unknown as Window });

    it("sends an edit of the document of the form to the form and calls the endpoint for no other", () => {
      const admin = adminWindow();
      const routes = routesTold(framedPage(admin), toldForms(headerThroughTheEndpoint));

      expect(routes.formOf(TITLE)).toBe(admin);
      expect(routes.proxyOf(TITLE)).toBeNull();
    });

    it("calls the endpoint through the admin for a document no form takes", () => {
      const admin = adminWindow();
      const routes = routesTold(framedPage(admin), toldForms(headerThroughTheEndpoint));

      expect(routes.formOf(HEADER_LABEL)).toBeNull();
      expect(routes.proxyOf(HEADER_LABEL)).toBe(admin);
    });

    it("calls the endpoint through the admin for a document a drawer holds", () => {
      const admin = adminWindow();
      const routes = routesTold(
        framedPage(admin),
        toldForms(() => "admin")
      );

      expect(routes.formOf(HEADER_LABEL)).toBeNull();
      expect(routes.proxyOf(HEADER_LABEL)).toBe(admin);
    });

    it("takes a window the admin opened as next to the admin once it told of its forms", () => {
      const admin = adminWindow();
      const routes = routesTold(pageOpenedBy(admin), toldForms(headerThroughTheEndpoint));

      expect(routes.currentAdmin()).toBe(admin);
      expect(routes.proxyOf(HEADER_LABEL)).toBe(admin);
    });

    it("keeps the route an edit began with when the admin tells of other forms meanwhile", () => {
      const admin = adminWindow();
      let route: AdminFormRoute = "endpoint";
      const routes = routesTold(
        framedPage(admin),
        toldForms(() => route)
      );
      routes.pin(HEADER_LABEL);

      route = "form";

      expect(routes.formOf(HEADER_LABEL)).toBeNull();
      expect(routes.proxyOf(HEADER_LABEL)).toBe(admin);
    });

    it("calls the endpoint of the page itself once the admin window that took the call is replaced", () => {
      const page = framedPage(adminWindow());
      const routes = routesTold(page, toldForms(headerThroughTheEndpoint));
      routes.pin(HEADER_LABEL);

      page.parent = adminWindow();

      expect(routes.proxyOf(HEADER_LABEL)).toBeNull();
    });

    it("calls the endpoint of the page itself in a page of its own", () => {
      const routes = routesTold(pageOfItsOwn(), toldForms(headerThroughTheEndpoint));

      expect(routes.formOf(HEADER_LABEL)).toBeNull();
      expect(routes.proxyOf(HEADER_LABEL)).toBeNull();
    });
  });

  describe("the endpoint an edit is sent through", () => {
    const HEADER = {
      collectionSlug: "header",
      docId: "3",
      key: "label",
      kind: "collection",
    } as const;

    it("is the endpoint of the page itself in a page of its own", async () => {
      const endpoints = endpointsInMemory();
      const routes = routesOf(pageOfItsOwn(), () => false, endpoints);

      await routes.senderOf(TITLE).endpoint().caller.post("edit", TITLE);

      expect(routes.senderOf(TITLE).mediaApi()).toBe(endpoints.mediaApiOfThePage);
      expect(endpoints.posted).toEqual([{ body: TITLE, path: "edit", through: "page" }]);
    });

    it("is the admin for a document no form takes, and its form for the document of the form", async () => {
      const admin = adminWindow();
      const endpoints = endpointsInMemory();
      const routes = createEditRoutes({
        adminForms: toldForms(headerThroughTheEndpoint),
        endpoints,
        holdsAnyForm: () => false,
        win: framedPage(admin) as unknown as Window,
      });

      await routes.senderOf(HEADER).endpoint().caller.post("edit", HEADER);

      expect(endpoints.posted).toEqual([{ body: HEADER, path: "edit", through: "admin 1" }]);
      expect(routes.senderOf(HEADER).mediaApi()).toBe(endpoints.adminAt(admin).endpointMediaApi);
      expect(routes.senderOf(TITLE).mediaApi()).toBe(endpoints.adminAt(admin).formMediaApi);
    });
  });

  describe("what executes an operation on the rows of a document", () => {
    const PAGE = { collectionSlug: "page", docId: "1", kind: "collection" } as const;
    const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;

    const routesNextTo = (
      admin: Window,
      forms: AdminForms | null,
      endpoints = endpointsInMemory()
    ) =>
      createEditRoutes({
        adminForms: forms,
        endpoints,
        holdsAnyForm: () => false,
        win: framedPage(admin) as unknown as Window,
      });

    it("is the form of the admin for the document that form takes, next to an admin that supports rows", () => {
      const admin = adminWindow();
      const endpoints = endpointsInMemory();
      const routes = routesNextTo(admin, toldForms(headerThroughTheEndpoint, true), endpoints);

      expect(routes.rowExecutorOf(PAGE, false)).toBe(endpoints.adminAt(admin).rows);
    });

    const LINKS = { ...HEADER, locale: "en", path: "links" };

    const OPTIONS: VeRowOptions = {
      addsRows: true,
      blocks: [],
      canUpdate: true,
      hidableRowIds: [],
      hiddenRowIds: [],
      isSortable: true,
      kind: "array",
      maxRows: null,
      minRows: 0,
      readOnly: false,
      rowIds: [],
    };

    const tellsItsRows = (endpoints: EndpointsInMemory, rowIds: string[] = ["a", "b"]) =>
      endpoints.replyOnce(() =>
        Promise.resolve({ answer: { options: { ...OPTIONS, rowIds } }, ok: true })
      );

    const headerThrough =
      (route: AdminFormRoute) =>
      (document: VeDocument): AdminFormRoute =>
        document.collectionSlug === "header" ? route : "form";

    it("is the endpoint, asked through the admin, for a document that has no open form", async () => {
      const admin = adminWindow();
      const endpoints = endpointsInMemory();
      tellsItsRows(endpoints);
      endpoints.replyAlways(() =>
        Promise.resolve({ answer: { ok: true, rowIds: ["b", "a"] }, ok: true })
      );
      const routes = routesNextTo(admin, toldForms(headerThrough("endpoint"), true), endpoints);

      const answer = await routes
        .rowExecutorOf(HEADER, false)
        ?.operate(LINKS, { by: 1, rowId: "a", type: "move" });

      expect(answer).toEqual({ ok: true });
      expect(endpoints.posted).toEqual([
        { body: LINKS, path: VE_ROW_OPTIONS_PATH, through: "admin 1" },
        {
          body: {
            ...LINKS,
            base: ["a", "b"],
            operation: { by: 1, rowId: "a", type: "move" },
            operationId: expect.stringMatching(/^[0-9a-f]{24}$/u),
          },
          path: VE_ROW_OPERATION_PATH,
          through: "admin 1",
        },
      ]);
    });

    it("tells the endpoint the rows the page knew, from the options it asked and from each answer", async () => {
      const admin = adminWindow();
      const endpoints = endpointsInMemory();
      const options = { ...OPTIONS, rowIds: ["a", "b"] };
      endpoints.replyOnce(() => Promise.resolve({ answer: { options }, ok: true }));
      endpoints.replyAlways(() =>
        Promise.resolve({ answer: { ok: true, rowIds: ["b", "a"] }, ok: true })
      );
      const executor = routesNextTo(
        admin,
        toldForms(headerThrough("endpoint"), true),
        endpoints
      ).rowExecutorOf(HEADER, false);

      expect(await executor?.optionsOf(LINKS)).toEqual(options);
      await executor?.operate(LINKS, { by: 1, rowId: "a", type: "move" });
      await executor?.operate(LINKS, { by: -1, rowId: "a", type: "move" });

      expect(
        endpoints.posted.map(({ body, path }) => [path, (body as { base?: string[] }).base])
      ).toEqual([
        [VE_ROW_OPTIONS_PATH, undefined],
        [VE_ROW_OPERATION_PATH, ["a", "b"]],
        [VE_ROW_OPERATION_PATH, ["b", "a"]],
      ]);
    });

    it("reads a refusal of the endpoint as the page tells a refusal of a form", async () => {
      const admin = adminWindow();
      const endpoints = endpointsInMemory();
      const executor = routesNextTo(
        admin,
        toldForms(headerThrough("endpoint"), true),
        endpoints
      ).rowExecutorOf(HEADER, false);
      tellsItsRows(endpoints);
      const refusedWith = async (answer: object) => {
        endpoints.replyOnce(() => Promise.resolve({ answer, ok: false }));
        return executor?.operate(LINKS, { rowId: "a", type: "remove" });
      };

      expect(await refusedWith({ ok: false, reason: "changed" })).toEqual({
        ok: false,
        refusal: "changed",
      });
      expect(await refusedWith({ ok: false, reason: "no-drafts" })).toEqual({
        ok: false,
        refusal: "not-editable",
      });
      expect(await refusedWith({ ok: false, reason: "failed" })).toEqual({
        ok: false,
        refusal: "failed",
      });
      endpoints.replyOnce(() =>
        Promise.resolve({ answer: { ok: false, refusal: "limit" }, ok: true })
      );
      expect(await executor?.operate(LINKS, { rowId: "a", type: "remove" })).toEqual({
        ok: false,
        refusal: "limit",
      });
    });

    it("tells the admin that the document was written after a write through it, so its preview is rendered again", async () => {
      const admin = adminWindow();
      const endpoints = endpointsInMemory();
      tellsItsRows(endpoints);
      endpoints.replyOnce(() => Promise.resolve({ answer: { ok: true, rowIds: [] }, ok: true }));
      endpoints.replyOnce(() =>
        Promise.resolve({ answer: { ok: false, reason: "changed" }, ok: false })
      );
      const executor = routesNextTo(
        admin,
        toldForms(headerThrough("endpoint"), true),
        endpoints
      ).rowExecutorOf(HEADER, false);

      await executor?.operate(LINKS, { rowId: "a", type: "remove" });
      await executor?.operate(LINKS, { rowId: "b", type: "remove" });

      expect(endpoints.told).toEqual([
        {
          message: { ...HEADER, locale: "en", type: VE_DOCUMENT_WRITTEN_TYPE },
          through: "admin 1",
        },
      ]);
      expect(executor?.savesADraft).toBe(true);
    });

    it("keeps the rows it knew after a refusal, so the next operation is checked against them as well", async () => {
      const endpoints = endpointsInMemory();
      tellsItsRows(endpoints);
      endpoints.replyOnce(() =>
        Promise.resolve({ answer: { ok: false, reason: "changed" }, ok: false })
      );
      endpoints.replyAlways(() =>
        Promise.resolve({ answer: { ok: true, rowIds: ["b"] }, ok: true })
      );
      const executor = routesNextTo(
        adminWindow(),
        toldForms(headerThrough("endpoint"), true),
        endpoints
      ).rowExecutorOf(HEADER, false);

      await executor?.operate(LINKS, { rowId: "a", type: "remove" });
      await executor?.operate(LINKS, { rowId: "a", type: "remove" });

      expect(endpoints.posted.map(({ body }) => (body as { base?: string[] }).base)).toEqual([
        undefined,
        ["a", "b"],
        ["a", "b"],
      ]);
    });

    describe("after an operation the endpoint never answered", () => {
      const unanswered = async (rowsFoundNext: string[]) => {
        const endpoints = endpointsInMemory();
        tellsItsRows(endpoints);
        endpoints.replyOnce(() => Promise.resolve({ answer: null, ok: false }));
        tellsItsRows(endpoints, rowsFoundNext);
        endpoints.replyAlways(() =>
          Promise.resolve({ answer: { ok: true, rowIds: ["a", "b", "copy"] }, ok: true })
        );
        const executor = routesNextTo(
          adminWindow(),
          toldForms(headerThrough("endpoint"), true),
          endpoints
        ).rowExecutorOf(HEADER, false);
        const first = await executor?.operate(LINKS, { rowId: "a", type: "duplicate" });
        const second = await executor?.operate(LINKS, { rowId: "a", type: "duplicate" });
        return { endpoints, first, second };
      };

      it("asks the rows again and sends nothing more when the operation had been done after all, telling the admin of the write", async () => {
        const { endpoints, first, second } = await unanswered(["a", "copy", "b"]);

        expect(first).toEqual({ ok: false, refusal: "failed" });
        expect(second).toEqual({ ok: false, refusal: "changed" });
        expect(endpoints.posted.map(({ path }) => path)).toEqual([
          VE_ROW_OPTIONS_PATH,
          VE_ROW_OPERATION_PATH,
          VE_ROW_OPTIONS_PATH,
        ]);
        expect(endpoints.told).toHaveLength(1);
      });

      it("runs the next operation when the rows are still the ones it knew", async () => {
        const { endpoints, second } = await unanswered(["a", "b"]);

        expect(second).toMatchObject({ ok: true });
        expect(endpoints.posted.at(-1)).toMatchObject({
          body: { base: ["a", "b"] },
          path: VE_ROW_OPERATION_PATH,
        });
      });
    });

    it("is nothing for a document a drawer of the admin holds or whose route is not known", () => {
      const admin = adminWindow();
      const routeOfHeader = (route: AdminFormRoute) =>
        routesNextTo(admin, toldForms(headerThrough(route), true)).rowExecutorOf(HEADER, false);

      expect(routeOfHeader("admin")).toBeNull();
      expect(routeOfHeader("unknown")).toBeNull();
    });

    it("is nothing for a document without a form where the site opens other documents in the admin", () => {
      const routes = createEditRoutes({
        adminForms: toldForms(headerThrough("endpoint"), true),
        editsOtherDocuments: () => false,
        endpoints: endpointsInMemory(),
        holdsAnyForm: () => false,
        win: framedPage(adminWindow()) as unknown as Window,
      });

      expect(routes.rowExecutorOf(HEADER, false)).toBeNull();
      expect(routes.rowExecutorOf(PAGE, false)).not.toBeNull();
    });

    it("is nothing next to an admin that does not say it supports rows, or told nothing", () => {
      const admin = adminWindow();

      expect(
        routesNextTo(
          admin,
          toldForms(() => "form")
        ).rowExecutorOf(PAGE, false)
      ).toBeNull();
      expect(routesNextTo(admin, null).rowExecutorOf(PAGE, false)).toBeNull();
    });

    it("is the endpoint of the page itself in a window an admin opened that told it nothing, such as the tab of the Preview button, once the admin had its turn", () => {
      const endpoints = endpointsInMemory();
      const routes = createEditRoutes({
        adminForms: { ...toldForms(() => "unknown"), isKnown: () => false },
        endpoints,
        holdsAnyForm: () => false,
        win: pageOpenedBy(adminWindow()) as unknown as Window,
      });

      expect(routes.rowExecutorOf(PAGE, false)).toBeNull();
      expect(routes.rowExecutorOf(PAGE, true)).not.toBeNull();
      expect(routes.rowExecutorOf(HEADER, true)).toBe(routes.rowExecutorOf(PAGE, true));
    });

    it("is the endpoint, asked by the page itself, in a page of its own, which tells the site of each write", async () => {
      let edited = 0;
      const endpoints = endpointsInMemory();
      tellsItsRows(endpoints);
      endpoints.replyAlways(() => Promise.resolve({ answer: { ok: true, rowIds: [] }, ok: true }));
      const routes = createEditRoutes({
        adminForms: toldForms(() => "form", true),
        endpoints,
        holdsAnyForm: () => false,
        onEdited: () => {
          edited += 1;
        },
        win: pageOfItsOwn() as unknown as Window,
      });

      await routes
        .rowExecutorOf(PAGE, false)
        ?.operate({ ...PAGE, path: "layout" }, { rowId: "a", type: "remove" });

      expect(endpoints.posted).toMatchObject([
        { path: VE_ROW_OPTIONS_PATH, through: "page" },
        { path: VE_ROW_OPERATION_PATH, through: "page" },
      ]);
      expect(edited).toBe(1);
      expect(endpoints.told).toEqual([]);
    });
  });

  describe("the endpoint the documents of the page are asked of", () => {
    it("is the endpoint of the page itself in a page of its own", () => {
      const endpoints = endpointsInMemory();

      expect(routesOf(pageOfItsOwn(), () => false, endpoints).endpointOfDocuments(false)).toBe(
        endpoints.ofThePage
      );
    });

    it("is none while the admin that opened the page may still tell of its forms", () => {
      const endpoints = endpointsInMemory();
      const routes = routesOf(pageOpenedBy(adminWindow()), () => false, endpoints);

      expect(routes.endpointOfDocuments(false)).toBeNull();
      expect(routes.endpointOfDocuments(true)).toBe(endpoints.ofThePage);
    });

    it("is the admin once it told of its forms, and none before", () => {
      const admin = adminWindow();
      const endpoints = endpointsInMemory();
      const page = framedPage(admin) as unknown as Window;
      const untold = createEditRoutes({ endpoints, holdsAnyForm: () => false, win: page });
      const told = createEditRoutes({
        adminForms: toldForms(() => "form"),
        endpoints,
        holdsAnyForm: () => false,
        win: page,
      });

      expect(untold.endpointOfDocuments(true)).toBeNull();
      expect(told.endpointOfDocuments(false)).toBe(endpoints.adminAt(admin).endpoint);
    });
  });
});
