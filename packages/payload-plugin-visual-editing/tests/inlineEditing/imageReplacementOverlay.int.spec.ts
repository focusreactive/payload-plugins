import type { MockInstance } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay, OverlayCtx } from "../../src/client/createOverlay";

import type { ImageSize } from "../../src/client/inlineEditing/shownImage";

import { createOverlay } from "../../src/client/createOverlay";
import { MEDIA_API_TIME_LIMIT_MS } from "../../src/client/inlineEditing/adminEditChannel";
import { THUMBNAIL_SIZE } from "../../src/client/inlineEditing/imageReplacement";
import { DATA_VE_MEDIA_PICKER_ATTR } from "../../src/client/inlineEditing/mediaPicker";
import { DATA_VE_SAVE_STATUS_ATTR } from "../../src/client/inlineEditing/saveStatus";
import { DATA_VE_ACTION_ATTR } from "../../src/client/overlay/constants";
import {
  DATA_VE_COLLECTION_ATTR,
  DATA_VE_DOC_ID_ATTR,
  DATA_VE_KEY_ATTR,
  DATA_VE_KIND_ATTR,
  DATA_VE_LIVE_RICH_TEXT_ATTR,
  DATA_VE_LOCALE_ATTR,
  DATA_VE_PATH_ATTR,
  DATA_VE_VALUE_ID_ATTR,
  VE_DOCUMENTS_PATH,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_FIELD_EDIT_REFUSED_TYPE,
  VE_FIELD_EDIT_TYPE,
  VE_FIELD_SNAPSHOT_TYPE,
  VE_MEDIA_OPTIONS_ANSWER_TYPE,
  VE_MEDIA_OPTIONS_PATH,
  VE_MEDIA_OPTIONS_REQUEST_TYPE,
  VE_MEDIA_PICKED_TYPE,
  VE_MEDIA_PICK_CANCELLED_TYPE,
  VE_MESSAGE_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_PICK_MEDIA_TYPE,
} from "../../src/shared/protocol";

import { markedText } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import {
  ADMIN_ORIGIN,
  postFromAdmin,
  restorePreviewWindow,
  stubAdminWindow,
  stubOpenerWindow,
} from "../support/previewWindow";
import { flushMutations } from "../support/time";

const CMS = "https://cms.example.com";
const PAYLOAD_API = `${CMS}/api`;

const PAGE = { collectionSlug: "page", docId: "1", kind: "collection" } as const;

const IMAGE_FIELD = { ...PAGE, key: "image", locale: "en" };

const LIGHTHOUSE = {
  alt: "A lighthouse",
  filename: "lighthouse.jpg",
  id: 9,
  thumbnailUrl: "/api/media/file/lighthouse-small.jpg",
  url: "/api/media/file/lighthouse.jpg",
};

const stega = (visible: string, path = "title", document: object = PAGE) =>
  markedText(visible, { ...PAGE, ...document, path });

const actionButton = () =>
  document.querySelector<HTMLButtonElement>(`[${DATA_VE_ACTION_ATTR}]`) as HTMLButtonElement;

const offersReplacement = (target: Element) => {
  target.dispatchEvent(new MouseEvent("mouseenter"));
  const button = actionButton();
  return button.style.display !== "none" && button.textContent === "Replace image";
};

const picker = () =>
  document.querySelector<HTMLElement>(`[${DATA_VE_MEDIA_PICKER_ATTR}]`)?.shadowRoot ?? null;

const statusLabel = () =>
  document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)?.shadowRoot?.querySelector("span")
    ?.textContent;

const retryButton = () =>
  document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)?.shadowRoot?.querySelector("button") ??
  null;

const retry = () => retryButton()?.click();

const messagesOfType = (post: ReturnType<typeof vi.fn>, type: string) =>
  post.mock.calls.map(([message]) => message as { type: string }).filter((m) => m.type === type);

const renderImage = (src = "/old.jpg") => {
  const rendered = document.createElement("img");
  rendered.setAttribute("src", src);
  rendered.setAttribute("srcset", `${src} 1x, /old@2x.jpg 2x`);
  return rendered;
};

describe("replacing an image on the page", () => {
  let main: HTMLElement;
  let image: HTMLImageElement;
  let overlay: Overlay;
  let ctx: OverlayCtx;
  let fetchApi: ReturnType<typeof vi.fn>;
  let isSaved: boolean;
  let listed: object[];
  let optionsStatus: number;
  let optionsRefusal: string | undefined;
  let open: MockInstance<typeof window.open>;

  const mark = <Target extends HTMLElement>(target: Target, path = "image", key?: string) => {
    target.setAttribute(DATA_VE_PATH_ATTR, path);
    target.setAttribute(DATA_VE_COLLECTION_ATTR, "page");
    target.setAttribute(DATA_VE_KIND_ATTR, "collection");
    target.setAttribute(DATA_VE_DOC_ID_ATTR, "1");
    if (key) target.setAttribute(DATA_VE_KEY_ATTR, key);
    return target;
  };

  const render = async <Target extends HTMLElement>(target: Target) => {
    main.append(target);
    await flushMutations();
    return target;
  };

  const start = (overrides: Partial<OverlayCtx> = {}) => {
    ctx = overlayCtx({
      inlineEditing: true,
      instantPreview: true,
      locale: "en",
      mode: "hover",
      payloadApi: PAYLOAD_API,
      ...overrides,
    });
    overlay = createOverlay(main, () => ctx);
  };

  const requestsTo = (path: string) =>
    fetchApi.mock.calls
      .filter(([url]) => url === `${PAYLOAD_API}${path}`)
      .map(([, init]) => JSON.parse((init as RequestInit).body as string));

  const useLighthouse = async () => {
    offersReplacement(image);
    click(actionButton());
    await flushMutations();
    picker()?.querySelector<HTMLButtonElement>(".grid button")?.click();
    picker()?.querySelector<HTMLButtonElement>('[data-action="use"]')?.click();
    await flushMutations();
  };

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
    const heading = document.createElement("h1");
    heading.textContent = stega("Hello");
    image = mark(renderImage());
    main.append(heading, image);
    isSaved = true;
    listed = [LIGHTHOUSE];
    optionsStatus = 200;
    optionsRefusal = undefined;
    fetchApi = vi.fn((url: string) => {
      const isListing = url.endsWith("/media-options");
      const body = isListing
        ? {
            collection: "media",
            documents: listed,
            hasNextPage: false,
            reason: optionsRefusal,
          }
        : { saved: isSaved };
      const status = isListing ? optionsStatus : 200;
      const response = { json: () => Promise.resolve(body), ok: status === 200, status };
      return Promise.resolve(response as Response);
    });
    vi.stubGlobal("fetch", fetchApi);
    open = vi.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    overlay.dispose();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    open.mockRestore();
  });

  describe("on a page of its own", () => {
    beforeEach(() => start());

    it("offers to replace an image that names its upload field", () => {
      expect(offersReplacement(image)).toBe(true);
    });

    it("offers it for a picture and for an element around one image", async () => {
      const picture = mark(document.createElement("picture"), "cover");
      picture.append(document.createElement("source"), renderImage());
      const figure = mark(document.createElement("figure"), "portrait");
      figure.append(renderImage());
      await render(picture);
      await render(figure);

      expect(offersReplacement(picture)).toBe(true);
      expect(offersReplacement(figure)).toBe(true);
    });

    it("offers nothing for an element around several images or none", async () => {
      const gallery = mark(document.createElement("div"), "gallery");
      gallery.append(renderImage(), renderImage());
      const related = mark(document.createElement("div"), "related");
      await render(gallery);
      await render(related);

      expect(offersReplacement(gallery)).toBe(false);
      expect(offersReplacement(related)).toBe(false);
    });

    it("offers nothing for an element that shows a text field next to its image", async () => {
      const card = mark(document.createElement("div"), "card");
      const caption = document.createElement("p");
      caption.textContent = stega("A harbour", "caption");
      card.append(renderImage(), caption);
      await render(card);

      expect(offersReplacement(card)).toBe(false);
    });

    it("offers nothing for rich text, also when it holds one image and no text", async () => {
      const richText = mark(document.createElement("div"), "body");
      richText.setAttribute(DATA_VE_LIVE_RICH_TEXT_ATTR, "{}");
      richText.append(renderImage());
      await render(richText);

      expect(offersReplacement(richText)).toBe(false);
    });

    it("offers nothing for an image that is the target of its description", async () => {
      const described = renderImage();
      described.setAttribute("alt", stega("A harbour", "alt", { collectionSlug: "media" }));
      await render(described);

      expect(described.hasAttribute(DATA_VE_PATH_ATTR)).toBe(true);
      expect(offersReplacement(described)).toBe(false);
    });

    it("offers to replace an image whose description names its upload field, and saves from the media it showed", async () => {
      image.remove();
      image = await render(renderImage("/images/harbour.jpg?width=1080"));
      image.setAttribute("alt", stega("A harbour", "image", { valueId: "3" }));
      await flushMutations();

      expect(offersReplacement(image)).toBe(true);
      expect(image.getAttribute(DATA_VE_VALUE_ID_ATTR)).toBe("3");

      await useLighthouse();

      expect(image.getAttribute("src")).toBe(`${CMS}/api/media/file/lighthouse.jpg`);
      expect(requestsTo("/visual-editing/field-edit")).toEqual([
        { ...IMAGE_FIELD, base: "3", value: "9" },
      ]);
    });

    describe("whose description names its upload field", () => {
      beforeEach(async () => {
        image.remove();
        image = await render(renderImage());
        image.setAttribute("alt", stega("A harbour", "image", { valueId: "3" }));
        await flushMutations();
      });

      it("shows the description of the picked media", async () => {
        await useLighthouse();

        expect(image.getAttribute("alt")).toBe("A lighthouse");
      });

      it("shows no description for picked media that has none", async () => {
        const { alt: _alt, ...undescribed } = LIGHTHOUSE;
        listed = [undescribed];

        await useLighthouse();

        expect(image.getAttribute("alt")).toBe("");
      });

      it("shows its own description again when the save is refused", async () => {
        isSaved = false;

        await useLighthouse();

        expect(image.getAttribute("alt")).toBe("A harbour");
      });
    });

    it("leaves the description of an image the page marked itself", async () => {
      image.setAttribute("alt", "Old harbour");

      await useLighthouse();

      expect(image.getAttribute("alt")).toBe("Old harbour");
    });

    it("offers it for an element the page marked around one image whose description names the field too", async () => {
      const figure = mark(document.createElement("figure"), "portrait");
      const portrait = renderImage();
      portrait.setAttribute("alt", stega("A portrait", "portrait", { valueId: "4" }));
      figure.append(portrait);
      await render(figure);

      expect(portrait.hasAttribute(DATA_VE_PATH_ATTR)).toBe(false);
      expect(offersReplacement(figure)).toBe(true);
    });

    it("offers nothing for a value read in every locale", async () => {
      const localized = mark(renderImage(), "localizedImage");
      localized.setAttribute(DATA_VE_LOCALE_ATTR, "de");
      await render(localized);

      expect(offersReplacement(localized)).toBe(false);
    });

    it("offers nothing while editing on the page is off", () => {
      ctx = { ...ctx, inlineEditing: false };
      overlay.applyMode();

      expect(offersReplacement(image)).toBe(false);
    });

    it("lists the media of the field in a picker when the button is clicked", async () => {
      offersReplacement(image);

      click(actionButton());
      await flushMutations();

      expect(requestsTo("/visual-editing/media-options")).toEqual([
        { ...IMAGE_FIELD, page: 1, search: "" },
      ]);
      expect(picker()?.querySelector(".grid span")?.textContent).toBe("lighthouse.jpg");
    });

    it("names the row of a list by its id", async () => {
      const ofRow = await render(mark(renderImage(), "layout.0.image", "layout.row-a.image"));
      offersReplacement(ofRow);

      click(actionButton());
      await flushMutations();

      expect(requestsTo("/visual-editing/media-options")).toMatchObject([
        { key: "layout.row-a.image" },
      ]);
    });

    it("shows the picked media at once and saves it into the field", async () => {
      await useLighthouse();

      expect(image.getAttribute("src")).toBe(`${CMS}/api/media/file/lighthouse.jpg`);
      expect(image.hasAttribute("srcset")).toBe(false);
      expect(requestsTo("/visual-editing/field-edit")).toEqual([{ ...IMAGE_FIELD, value: "9" }]);
      expect(statusLabel()).toBe("Saved");
    });

    it("shows the picked media at the address the site gives for it", async () => {
      const buildImageUrl = vi.fn(
        ({ filename }: { filename?: string }) => `/images/${filename}?width=1080`
      );
      ctx = { ...ctx, buildImageUrl };

      await useLighthouse();

      expect(image.getAttribute("src")).toBe("/images/lighthouse.jpg?width=1080");
      expect(buildImageUrl).toHaveBeenCalledWith(expect.objectContaining(LIGHTHOUSE));
    });

    describe("the thumbnails of the picker", () => {
      const openPicker = async () => {
        offersReplacement(image);
        click(actionButton());
        await flushMutations();
      };

      const thumbnailSrc = () => picker()?.querySelector(".grid img")?.getAttribute("src");

      it("are at the address the site gives for the thumbnail of the media, at the size of a thumbnail", async () => {
        const buildImageUrl = vi.fn(
          ({ url }: { url: string }, size?: ImageSize) =>
            `/_image?url=${encodeURIComponent(url)}&w=${size?.width ?? 1920}`
        );
        ctx = { ...ctx, buildImageUrl };

        await openPicker();

        expect(thumbnailSrc()).toBe(
          `/_image?url=${encodeURIComponent(LIGHTHOUSE.thumbnailUrl)}&w=${THUMBNAIL_SIZE.width}`
        );
        expect(buildImageUrl).toHaveBeenCalledWith(
          { ...LIGHTHOUSE, url: LIGHTHOUSE.thumbnailUrl },
          THUMBNAIL_SIZE
        );
      });

      it("are at the address of the API when the site gives none", async () => {
        ctx = { ...ctx, buildImageUrl: () => undefined };

        await openPicker();

        expect(thumbnailSrc()).toBe(`${CMS}/api/media/file/lighthouse-small.jpg`);
      });

      it("are at the address of the API without the option", async () => {
        await openPicker();

        expect(thumbnailSrc()).toBe(`${CMS}/api/media/file/lighthouse-small.jpg`);
      });

      it("leave the picked image on the page at the full address the site gives", async () => {
        ctx = {
          ...ctx,
          buildImageUrl: ({ url }, size) => `/_image?url=${url}&w=${size?.width ?? 1920}`,
        };

        await useLighthouse();

        expect(image.getAttribute("src")).toBe("/_image?url=/api/media/file/lighthouse.jpg&w=1920");
      });
    });

    it("names the media the page shows as the one the save began from", async () => {
      image.setAttribute(DATA_VE_VALUE_ID_ATTR, "4");

      await useLighthouse();

      expect(requestsTo("/visual-editing/field-edit")).toEqual([
        { ...IMAGE_FIELD, base: "4", value: "9" },
      ]);
    });

    it("says the image was changed elsewhere when the endpoint refuses it as changed", async () => {
      image.setAttribute(DATA_VE_VALUE_ID_ATTR, "4");
      const answer = fetchApi.getMockImplementation() as (url: string) => Promise<Response>;
      fetchApi.mockImplementation((url: string) =>
        url.endsWith("/field-edit")
          ? Promise.resolve({
              json: () => Promise.resolve({ reason: "changed", saved: false }),
              ok: false,
              status: 412,
            } as Response)
          : answer(url)
      );

      await useLighthouse();

      expect(statusLabel()).toBe("Changed elsewhere, reload the page");
      expect(image.getAttribute("src")).toBe("/old.jpg");
    });

    it("says so when the save is refused, and saves again on Retry", async () => {
      isSaved = false;
      await useLighthouse();
      expect(statusLabel()).toBe("Not saved");
      isSaved = true;

      retry();
      await flushMutations();

      expect(requestsTo("/visual-editing/field-edit")).toHaveLength(2);
      expect(statusLabel()).toBe("Saved");
    });

    it("saves the picked image again on Retry after the endpoint could not be reached", async () => {
      const answer = fetchApi.getMockImplementation() as (url: string) => Promise<Response>;
      let isOffline = true;
      fetchApi.mockImplementation((url: string) =>
        isOffline && url.endsWith("/field-edit")
          ? Promise.reject(new Error("offline"))
          : answer(url)
      );
      await useLighthouse();
      expect(statusLabel()).toBe("Not saved");
      expect(image.getAttribute("src")).toBe("/old.jpg");
      isOffline = false;

      retry();
      await flushMutations();

      expect(requestsTo("/visual-editing/field-edit")).toHaveLength(2);
      expect(statusLabel()).toBe("Saved");
      expect(image.getAttribute("src")).toBe(`${CMS}/api/media/file/lighthouse.jpg`);
    });

    it("puts the image of the page back when the save is refused", async () => {
      isSaved = false;

      await useLighthouse();

      expect(image.getAttribute("src")).toBe("/old.jpg");
      expect(image.getAttribute("srcset")).toBe("/old.jpg 1x, /old@2x.jpg 2x");
    });

    it("shows the picked image again once a Retry saved it", async () => {
      isSaved = false;
      await useLighthouse();
      isSaved = true;

      retry();
      await flushMutations();

      expect(image.getAttribute("src")).toBe(`${CMS}/api/media/file/lighthouse.jpg`);
      expect(image.hasAttribute("srcset")).toBe(false);
    });

    it("opens the field in the admin when the endpoint says the field takes no media from the page", async () => {
      optionsStatus = 422;
      optionsRefusal = "not-editable";
      offersReplacement(image);

      click(actionButton());
      await flushMutations();

      expect(picker()).toBeNull();
      expect(open).toHaveBeenCalledTimes(1);
      expect(statusLabel()).toBeUndefined();
    });

    it("saves nothing when the picker is dismissed", async () => {
      offersReplacement(image);
      click(actionButton());
      await flushMutations();

      picker()?.querySelector<HTMLButtonElement>('[data-action="cancel"]')?.click();

      expect(image.getAttribute("src")).toBe("/old.jpg");
      expect(requestsTo("/visual-editing/field-edit")).toEqual([]);
    });

    it("removes the picker with the overlay", async () => {
      offersReplacement(image);
      click(actionButton());
      await flushMutations();

      overlay.dispose();

      expect(picker()).toBeNull();
      start();
    });
  });

  describe("on a page next to the admin", () => {
    const postToAdmin = vi.fn();

    const formOfThePage = () =>
      postFromAdmin({
        ...PAGE,
        fields: [{ key: "title", saved: "Hello", value: "Hello" }],
        locale: "en",
        type: VE_FIELD_SNAPSHOT_TYPE,
      });

    const picked = (overrides: object = {}) => ({
      ...IMAGE_FIELD,
      height: 600,
      type: VE_MEDIA_PICKED_TYPE,
      url: "/api/media/file/lighthouse.jpg",
      width: 800,
      ...overrides,
    });

    const openThePicker = async () => {
      offersReplacement(image);
      click(actionButton());
      await flushMutations();
    };

    const answerTheListOf = (admin: ReturnType<typeof vi.fn>, answer: unknown, ok = true) => {
      const [request] = messagesOfType(admin, VE_MEDIA_OPTIONS_REQUEST_TYPE).slice(-1) as {
        requestId?: string;
      }[];
      postFromAdmin({
        answer,
        ok,
        requestId: request?.requestId,
        type: VE_MEDIA_OPTIONS_ANSWER_TYPE,
      });
    };

    const listLighthouse = async (admin = postToAdmin) => {
      await openThePicker();
      answerTheListOf(admin, { collection: "media", documents: [LIGHTHOUSE], hasNextPage: false });
      await flushMutations();
    };

    const useListed = async () => {
      picker()?.querySelector<HTMLButtonElement>(".grid button")?.click();
      picker()?.querySelector<HTMLButtonElement>('[data-action="use"]')?.click();
      await flushMutations();
    };

    const ask = async (admin = postToAdmin) => {
      await listLighthouse(admin);
      await useListed();
    };

    beforeEach(() => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
      start();
    });

    it("offers nothing for a document the admin holds no form of", () => {
      expect(offersReplacement(image)).toBe(false);
    });

    it("offers nothing for an image the page asks to open in the admin", async () => {
      formOfThePage();
      const opensInTheAdmin = mark(renderImage(), "logo");
      opensInTheAdmin.setAttribute("data-ve-opens", "admin");
      await render(opensInTheAdmin);

      expect(offersReplacement(opensInTheAdmin)).toBe(false);
    });

    it("offers to replace the image once the admin sent values of its document", () => {
      formOfThePage();

      expect(offersReplacement(image)).toBe(true);
    });

    it("offers nothing for an image of another document than the open form", async () => {
      formOfThePage();
      const ofHeader = mark(renderImage(), "logo");
      ofHeader.setAttribute(DATA_VE_COLLECTION_ATTR, "header");
      await render(ofHeader);

      expect(offersReplacement(ofHeader)).toBe(false);
    });

    it("replaces an image of a document no form takes with the picker of the page, through the endpoints the admin calls", async () => {
      ctx.otherDocuments = "inline";
      formOfThePage();
      postFromAdmin({
        open: [PAGE],
        takesEdits: { ...PAGE, locale: "en" },
        type: VE_OPEN_FORMS_TYPE,
      });
      const ofHeader = mark(renderImage(), "logo");
      ofHeader.setAttribute(DATA_VE_COLLECTION_ATTR, "header");
      await render(ofHeader);
      type Request = { path: string; body: Record<string, unknown>; requestId: string };
      const requestsFor = (path: string) =>
        (messagesOfType(postToAdmin, VE_ENDPOINT_REQUEST_TYPE) as unknown as Request[]).filter(
          (request) => request.path === path
        );
      const answer = (request: Request | undefined, answered: unknown) =>
        postFromAdmin({
          answer: answered,
          ok: true,
          requestId: request?.requestId,
          type: VE_ENDPOINT_ANSWER_TYPE,
        });

      expect(offersReplacement(ofHeader)).toBe(true);
      click(actionButton());
      await flushMutations();
      answer(requestsFor(VE_MEDIA_OPTIONS_PATH)[0], {
        collection: "media",
        documents: [LIGHTHOUSE],
        hasNextPage: false,
      });
      await flushMutations();
      picker()?.querySelector<HTMLButtonElement>(".grid button")?.click();
      picker()?.querySelector<HTMLButtonElement>('[data-action="use"]')?.click();
      await flushMutations();

      expect(messagesOfType(postToAdmin, VE_PICK_MEDIA_TYPE)).toEqual([]);
      expect(requestsFor(VE_MEDIA_OPTIONS_PATH)[0]?.body).toMatchObject({
        collectionSlug: "header",
        key: "logo",
      });
      expect(requestsFor(VE_FIELD_EDIT_PATH)[0]?.body).toMatchObject({
        collectionSlug: "header",
        key: "logo",
        value: "9",
      });
      expect(
        fetchApi.mock.calls.filter(([url]) => !String(url).endsWith(VE_DOCUMENTS_PATH))
      ).toEqual([]);
    });

    it("opens the picker of the page for an image of the document of the form and lists its media through the admin, asking for no drawer", async () => {
      formOfThePage();

      await openThePicker();

      expect(picker()).not.toBeNull();
      expect(messagesOfType(postToAdmin, VE_MEDIA_OPTIONS_REQUEST_TYPE)).toEqual([
        {
          ...IMAGE_FIELD,
          page: 1,
          requestId: expect.any(String),
          search: "",
          type: VE_MEDIA_OPTIONS_REQUEST_TYPE,
        },
      ]);
      expect(messagesOfType(postToAdmin, VE_PICK_MEDIA_TYPE)).toEqual([]);
      expect(postToAdmin.mock.calls.every(([, origin]) => origin === ADMIN_ORIGIN)).toBe(true);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toEqual([]);
      expect(fetchApi).not.toHaveBeenCalled();
    });

    it("asks the form of the admin to take the media picked on the page and says the form holds unsaved changes", async () => {
      formOfThePage();

      await ask();

      expect(picker()).toBeNull();
      expect(messagesOfType(postToAdmin, VE_PICK_MEDIA_TYPE)).toEqual([
        { ...IMAGE_FIELD, mediaId: 9, type: VE_PICK_MEDIA_TYPE },
      ]);
      expect(messagesOfType(postToAdmin, VE_FIELD_EDIT_TYPE)).toEqual([]);
      expect(statusLabel()).toBe("In the admin form, not saved yet");
      expect(fetchApi).not.toHaveBeenCalled();
    });

    it("shows the media the admin picked and says the form holds unsaved changes", async () => {
      formOfThePage();
      await ask();

      postFromAdmin(picked());

      expect(image.getAttribute("src")).toBe(`${CMS}/api/media/file/lighthouse.jpg`);
      expect(image.hasAttribute("srcset")).toBe(false);
      expect(statusLabel()).toBe("In the admin form, not saved yet");
    });

    it("shows the media the admin picked at the address the site gives for it", async () => {
      const buildImageUrl = vi.fn(({ filename }: { filename?: string }) => `/images/${filename}`);
      ctx = { ...ctx, buildImageUrl };
      formOfThePage();
      await ask();

      postFromAdmin(picked({ alt: "A lighthouse", filename: "lighthouse.jpg", id: 9 }));

      expect(image.getAttribute("src")).toBe("/images/lighthouse.jpg");
      expect(buildImageUrl).toHaveBeenCalledWith({
        alt: "A lighthouse",
        filename: "lighthouse.jpg",
        height: 600,
        id: 9,
        url: "/api/media/file/lighthouse.jpg",
        width: 800,
      });
    });

    it("asks a new admin window again, whatever the window that was asked first never answered", async () => {
      formOfThePage();
      await ask();
      const otherAdmin = vi.fn();
      stubAdminWindow({ postMessage: otherAdmin });

      await ask(otherAdmin);

      expect(messagesOfType(otherAdmin, VE_PICK_MEDIA_TYPE)).toHaveLength(1);
    });

    it("asks again once the admin window that was asked is closed", async () => {
      const closing = { closed: false, postMessage: postToAdmin };
      stubAdminWindow(closing);
      formOfThePage();
      await ask();

      await listLighthouse();
      closing.closed = true;
      await useListed();

      expect(messagesOfType(postToAdmin, VE_PICK_MEDIA_TYPE)).toHaveLength(2);
    });

    it("forgets a pick the admin cancelled and shows nothing it posts later", async () => {
      formOfThePage();
      await ask();

      postFromAdmin({ ...IMAGE_FIELD, type: VE_MEDIA_PICK_CANCELLED_TYPE });
      postFromAdmin(picked());

      expect(image.getAttribute("src")).toBe("/old.jpg");
    });

    it("ignores picked media that is not from the admin", async () => {
      formOfThePage();
      await ask();

      postFromAdmin(picked(), { origin: "https://elsewhere.example" });
      postFromAdmin(picked(), { source: {} });

      expect(image.getAttribute("src")).toBe("/old.jpg");
    });

    it("ignores picked media of a field it did not ask for", async () => {
      formOfThePage();
      await ask();

      postFromAdmin(picked({ key: "cover" }));
      postFromAdmin(picked({ url: undefined }));

      expect(image.getAttribute("src")).toBe("/old.jpg");
    });

    it("shows picked media once, not again for a later message", async () => {
      formOfThePage();
      await ask();
      postFromAdmin(picked());

      postFromAdmin(picked({ url: "/api/media/file/other.jpg" }));

      expect(image.getAttribute("src")).toBe(`${CMS}/api/media/file/lighthouse.jpg`);
    });

    it("closes the picker and opens the field when the form refuses to list media for the field", async () => {
      formOfThePage();
      await openThePicker();

      answerTheListOf(postToAdmin, { reason: "not-editable" }, false);
      await flushMutations();

      expect(picker()).toBeNull();
      expect(statusLabel()).toBeUndefined();
      expect(retryButton()).toBeNull();
      expect(messagesOfType(postToAdmin, VE_PICK_MEDIA_TYPE)).toEqual([]);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toMatchObject([{ path: "image" }]);
    });

    it("opens the field when the form refuses the picked media, keeps the image the page had and asks the form again on Retry", async () => {
      formOfThePage();
      await ask();

      postFromAdmin({ ...IMAGE_FIELD, reason: "not-editable", type: VE_FIELD_EDIT_REFUSED_TYPE });

      expect(image.getAttribute("src")).toBe("/old.jpg");
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toMatchObject([{ path: "image" }]);

      retry();

      expect(messagesOfType(postToAdmin, VE_PICK_MEDIA_TYPE)).toEqual([
        { ...IMAGE_FIELD, mediaId: 9, type: VE_PICK_MEDIA_TYPE },
        { ...IMAGE_FIELD, mediaId: 9, type: VE_PICK_MEDIA_TYPE },
      ]);
      expect(fetchApi).not.toHaveBeenCalled();
    });
  });

  describe("in a window the admin opened before it was told of a form", () => {
    const postToOpener = vi.fn();

    beforeEach(() => {
      postToOpener.mockClear();
      stubOpenerWindow({ closed: false, postMessage: postToOpener });
      start();
    });

    it("saves the picked image again through the endpoint on Retry once the admin told of a form", async () => {
      isSaved = false;
      await useLighthouse();
      expect(statusLabel()).toBe("Not saved");
      isSaved = true;
      postFromAdmin(
        {
          ...PAGE,
          fields: [{ key: "title", saved: "Hello", value: "Hello" }],
          locale: "en",
          type: VE_FIELD_SNAPSHOT_TYPE,
        },
        { source: window.opener }
      );

      retry();
      await flushMutations();

      expect(messagesOfType(postToOpener, VE_FIELD_EDIT_TYPE)).toEqual([]);
      expect(requestsTo("/visual-editing/field-edit")).toHaveLength(2);
      expect(statusLabel()).toBe("Saved");
    });
  });

  describe("in the pop-up window of Live Preview", () => {
    const postToOpener = vi.fn();

    afterEach(() => {
      vi.useRealTimers();
    });

    const fromOpener = (data: unknown) => postFromAdmin(data, { source: window.opener });

    const sentOfType = <Sent>(type: string) => messagesOfType(postToOpener, type) as Sent[];

    const optionsRequests = () => sentOfType<{ requestId: string }>(VE_MEDIA_OPTIONS_REQUEST_TYPE);

    const answerTheList = (answer: unknown, ok = true) => {
      const [request] = optionsRequests().slice(-1);
      fromOpener({ answer, ok, requestId: request?.requestId, type: VE_MEDIA_OPTIONS_ANSWER_TYPE });
    };

    const ask = async () => {
      offersReplacement(image);
      click(actionButton());
      await flushMutations();
    };

    beforeEach(() => {
      postToOpener.mockClear();
      stubOpenerWindow({ closed: false, postMessage: postToOpener });
      start();
      fromOpener({
        ...PAGE,
        fields: [{ key: "title", saved: "Hello", value: "Hello" }],
        locale: "en",
        type: VE_FIELD_SNAPSHOT_TYPE,
      });
    });

    it("opens the list of media in the pop-up and asks the admin for it, not the API of Payload", async () => {
      await ask();

      expect(picker()).not.toBeNull();
      expect(optionsRequests()).toEqual([
        {
          ...IMAGE_FIELD,
          page: 1,
          requestId: expect.any(String),
          search: "",
          type: VE_MEDIA_OPTIONS_REQUEST_TYPE,
        },
      ]);
      expect(sentOfType(VE_PICK_MEDIA_TYPE)).toEqual([]);
      expect(fetchApi).not.toHaveBeenCalled();
    });

    it("writes the media picked in the pop-up into the form of the admin", async () => {
      await ask();
      answerTheList({ collection: "media", documents: [LIGHTHOUSE], hasNextPage: false });
      await flushMutations();

      picker()?.querySelector<HTMLButtonElement>(".grid button")?.click();
      picker()?.querySelector<HTMLButtonElement>('[data-action="use"]')?.click();
      await flushMutations();

      expect(picker()).toBeNull();
      expect(sentOfType(VE_PICK_MEDIA_TYPE)).toEqual([
        { ...IMAGE_FIELD, mediaId: 9, type: VE_PICK_MEDIA_TYPE },
      ]);
      expect(statusLabel()).toBe("In the admin form, not saved yet");

      fromOpener({
        ...IMAGE_FIELD,
        type: VE_MEDIA_PICKED_TYPE,
        url: "/api/media/file/lighthouse.jpg",
      });

      expect(image.getAttribute("src")).toBe(`${CMS}/api/media/file/lighthouse.jpg`);
      expect(fetchApi).not.toHaveBeenCalled();
    });

    it("closes the list and opens the field when the admin refuses the field", async () => {
      await ask();

      answerTheList({ reason: "not-editable" }, false);
      await flushMutations();

      expect(picker()).toBeNull();
      expect(sentOfType(VE_MESSAGE_TYPE)).toMatchObject([{ path: "image" }]);
    });

    it("says the media could not be loaded when the admin does not answer in time", async () => {
      vi.useFakeTimers();
      offersReplacement(image);
      click(actionButton());

      const alert = () => picker()?.querySelector('[role="alert"]')?.textContent;
      await vi.advanceTimersByTimeAsync(MEDIA_API_TIME_LIMIT_MS - 1);

      expect(alert()).toBe("");

      await vi.advanceTimersByTimeAsync(1);

      expect(alert()).toBe("The media could not be loaded");
    });
  });
});
