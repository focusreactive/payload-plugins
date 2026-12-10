import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLocalReq, docAccessOperationGlobal } from "payload";
import type { GlobalConfig, Where } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";

let readRule: boolean | Where = true;

const siteSettings: GlobalConfig = {
  slug: "site-settings",
  access: { read: () => readRule, update: () => true },
  versions: { drafts: true },
  fields: [{ name: "title", type: "text", localized: true }],
};

const ONLY_WHEN_SAVED: Where = { createdAt: { exists: true } };

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({ unmanagedGlobals: [siteSettings] });
});

afterAll(async () => {
  await booted.cleanup();
});

const readAsCaller = (locale: string) =>
  booted.payload.findGlobal({
    slug: "site-settings" as never,
    locale: locale as never,
    fallbackLocale: false,
    overrideAccess: false,
    disableErrors: true,
    depth: 0,
  });

describe("what the translator assumes of a real Payload global, which unit tests state on doubles", () => {
  describe("a global that was never saved", () => {
    it("reads as empty under a read rule that answers true", async () => {
      readRule = true;

      const doc = await readAsCaller("de");

      expect(doc).toBeTruthy();
      expect((doc as Record<string, unknown>).title ?? null).toBeNull();
    });

    it("reads as null under a read rule that answers a query, with errors disabled", async () => {
      readRule = ONLY_WHEN_SAVED;

      expect(await readAsCaller("de")).toBeNull();
    });

    it("answers the access question from the rules, with empty data, and does not throw", async () => {
      readRule = true;
      const req = await createLocalReq({ locale: "en" }, booted.payload);

      const permissions = await docAccessOperationGlobal({
        globalConfig: booted.payload.globals.config.find((g) => g.slug === "site-settings")!,
        data: {},
        req,
      });

      expect(permissions).toMatchObject({ read: true, update: true });
    });

    it("answers the access question under a read rule that is a query without throwing not-found", async () => {
      readRule = ONLY_WHEN_SAVED;
      const req = await createLocalReq({ locale: "en" }, booted.payload);

      const asked = docAccessOperationGlobal({
        globalConfig: booted.payload.globals.config.find((g) => g.slug === "site-settings")!,
        data: {},
        req,
      });

      await expect(asked).resolves.toBeDefined();
    });
  });

  describe("a global saved in one locale", () => {
    beforeAll(async () => {
      readRule = true;
      await booted.payload.updateGlobal({
        slug: "site-settings" as never,
        locale: "en",
        draft: true,
        data: { title: "Site" } as never,
      });
    });

    it("reads another locale as empty when no fallback is asked for, not as the default locale's text", async () => {
      const de = (await readAsCaller("de")) as Record<string, unknown>;

      expect(de.title ?? null).toBeNull();
    });

    it("publishes one locale and leaves the other as it was", async () => {
      await booted.payload.updateGlobal({
        slug: "site-settings" as never,
        locale: "de",
        draft: true,
        data: { title: "Seite" } as never,
      });
      await booted.payload.updateGlobal({
        slug: "site-settings" as never,
        locale: "de",
        publishSpecificLocale: "de",
        data: { _status: "published" } as never,
      });

      const publishedDe = (await booted.payload.findGlobal({
        slug: "site-settings" as never,
        locale: "de",
        fallbackLocale: false,
        draft: false,
      })) as Record<string, unknown>;
      const publishedEn = (await booted.payload.findGlobal({
        slug: "site-settings" as never,
        locale: "en",
        fallbackLocale: false,
        draft: false,
      })) as Record<string, unknown>;

      expect(publishedDe.title).toBe("Seite");
      expect(publishedEn.title ?? null).toBeNull();
    });
  });
});
