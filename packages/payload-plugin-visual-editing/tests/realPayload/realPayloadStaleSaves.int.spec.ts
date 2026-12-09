import type { Payload } from "payload";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Rest } from "../support/restRequests";
import type { Site } from "../support/realPayload";

import { STALE_SAVE_MESSAGE, STALE_SAVE_STATUS } from "../../src/server/hooks/staleSaveHook";
import { rememberPageWrite } from "../../src/server/pageWrites";
import { storedDocumentOf } from "../../src/server/storedDocument";
import { withoutMarker } from "../../src/shared/stegaText";
import { START_TIMEOUT_MS, seedSite, startRealPayload } from "../support/realPayload";
import { restOf } from "../support/restRequests";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";

const NAME = "stale-saves";

type Saved = {
  doc?: { title?: string; siteName?: string; updatedAt?: string };
  errors?: { message: string }[];
};

describe("a save from a form that holds an older version of its document", () => {
  let payload: Payload;
  let rest: Rest;
  let site: Site;
  let editor: Headers;

  const autosave = (path: string, body: object, method = "PATCH") => {
    const headers = new Headers(editor);
    headers.set("Content-Type", "application/json");
    return rest(path, { body: JSON.stringify(body), headers, method });
  };

  const pagePath = () => `/pages/${site.home}?autosave=true&draft=true&depth=0`;

  const storedPage = () =>
    payload.findByID({ collection: "pages", depth: 0, draft: true, id: site.home });

  const storedTitle = async () => withoutMarker(String((await storedPage()).title));

  const HOME = () => ({ collectionSlug: "pages", docId: site.home, kind: "collection" as const });

  const writtenElsewhere = (title: string) =>
    payload.update({ collection: "pages", data: { title }, draft: true, id: site.home });

  const writtenOnThePage = async (title: string) =>
    rememberPageWrite(payload, HOME(), await writtenElsewhere(title));

  beforeAll(async () => {
    payload = await startRealPayload({
      autosave: true,
      name: NAME,
      plugin: { inlineEditing: true, instantPreview: true },
    });
    rest = restOf(payload, NAME);
    site = await seedSite(payload);
    editor = await signIn(payload, EDITOR);
  }, START_TIMEOUT_MS);

  afterAll(() => payload.destroy());

  it("is refused when the page wrote the stored version, and leaves what it wrote as it is", async () => {
    const { updatedAt: heldByTheForm } = await storedPage();
    await writtenOnThePage("Written in another window");

    const saved = await autosave(pagePath(), { title: "Stale", updatedAt: heldByTheForm });

    expect(saved.status).toBe(STALE_SAVE_STATUS);
    expect(((await saved.json()) as Saved).errors?.[0]?.message).toBe(STALE_SAVE_MESSAGE);
    expect(await storedTitle()).toBe("Written in another window");
  });

  it("goes through, save after save, for a form that keeps the version each save answers", async () => {
    let { updatedAt: heldByTheForm } = await storedPage();

    for (const title of ["First", "Second", "Third"]) {
      const saved = await autosave(pagePath(), { title, updatedAt: heldByTheForm });
      expect(saved.status).toBe(200);
      heldByTheForm = ((await saved.json()) as Saved).doc?.updatedAt as string;
    }

    expect(await storedTitle()).toBe("Third");
    expect((await storedPage()).updatedAt).toBe(heldByTheForm);
  });

  it("goes through when an earlier save of a form wrote the stored version, as two autosaves of one form in a row do", async () => {
    const { updatedAt: heldByTheForm } = await storedPage();
    await autosave(pagePath(), { title: "Typed", updatedAt: heldByTheForm });

    const saved = await autosave(pagePath(), { title: "Typed on", updatedAt: heldByTheForm });

    expect(saved.status).toBe(200);
    expect(await storedTitle()).toBe("Typed on");
  });

  it("goes through when it names no version", async () => {
    await writtenOnThePage("Written again");

    const saved = await autosave(pagePath(), { title: "Unversioned" });

    expect(saved.status).toBe(200);
  });

  it("is not checked for a write of the Local API", async () => {
    const { updatedAt } = await storedPage();
    await writtenOnThePage("Newer");

    await payload.update({
      collection: "pages",
      data: { title: "Local", updatedAt },
      draft: true,
      id: site.home,
    });

    expect(await storedTitle()).toBe("Local");
  });

  it("is refused for a global as well", async () => {
    const { updatedAt: heldByTheForm } = await payload.findGlobal({ depth: 0, slug: "settings" });
    await rememberPageWrite(
      payload,
      { collectionSlug: "settings", kind: "global" },
      await payload.updateGlobal({ data: { siteName: "Renamed elsewhere" }, slug: "settings" })
    );

    const saved = await autosave(
      "/globals/settings?depth=0",
      { siteName: "Stale", updatedAt: heldByTheForm },
      "POST"
    );

    expect(saved.status).toBe(STALE_SAVE_STATUS);
    const stored = await payload.findGlobal({ depth: 0, slug: "settings" });
    expect(withoutMarker(String(stored.siteName))).toBe("Renamed elsewhere");
  });

  it("is refused after a draft the plugin saved for the page", async () => {
    const { updatedAt: heldByTheForm } = await storedPage();
    const { user } = await payload.auth({ headers: editor });
    await storedDocumentOf(payload, HOME())?.saveDraftAsStored({
      autosave: true,
      data: { title: "Saved by the plugin" },
      key: "title",
      locale: undefined,
      user: user!,
    });

    const saved = await autosave(pagePath(), { title: "Stale", updatedAt: heldByTheForm });

    expect(saved.status).toBe(STALE_SAVE_STATUS);
    expect(await storedTitle()).toBe("Saved by the plugin");
  });
});
