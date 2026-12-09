import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Payload, PayloadRequest } from "payload";

import type { TranslatorGate } from "@focus-reactive/payload-plugin-translator";
import { documentTranslation } from "@focus-reactive/payload-plugin-translator";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import {
  callRoute,
  livePanelCollaborators,
  renderGuardedProbe,
  tokenOf,
  usersWithHiddenField,
} from "./panelHarness";

const current = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => current.headers }));

const { default: GuardedTarget } =
  (await import("@focus-reactive/payload-plugin-translator/client/shared/ui/GuardedTarget/GuardedTarget.server")) as {
    default: Parameters<typeof renderGuardedProbe>[1];
  };

type Seen = ReturnType<typeof snapshot>;

const snapshot = (req: PayloadRequest) => ({
  userId: req.user?.id,
  collection: req.user?.collection,
  strategy: (req.user as { _strategy?: string } | null)?._strategy,
  internalFlag: (req.user as { internalFlag?: string } | null)?.internalFlag,
  authorization: req.headers.get("authorization"),
  language: req.i18n?.language,
  locale: req.locale,
  fallbackLocale: req.fallbackLocale,
  searchParams: [...req.searchParams.entries()],
  payloadAPI: req.payloadAPI,
});

const seen: Seen[] = [];
const observe: TranslatorGate = ({ req }) => {
  seen.push(snapshot(req));
  return true;
};

let ctx: TestPayload;
let payload: Payload;
let admin: { id: string | number; token: string };
let staff: { id: string | number; token: string };

beforeAll(async () => {
  ctx = await bootTestPayload({
    collections: usersWithHiddenField(),
    access: {
      translate: observe,
      translateInBulk: () => true,
      publish: () => true,
      manageJobs: () => true,
    },
    modules: [
      documentTranslation(),
      {
        name: "probe",
        rights: { read: () => true },
        setup: (setup) =>
          setup.addRoute({
            method: "get",
            path: "/observe",
            right: { module: "translator", right: "translate" },
            handler: async () => Response.json({ ok: true }),
          }),
      },
    ],
    components: [],
  });
  payload = ctx.payload;
  admin = await tokenOf(payload, "admin@panel.test", { roles: ["admin"], internalFlag: "secret" });
  staff = await tokenOf(payload, "staff@panel.test", { roles: ["staff"], internalFlag: "hidden" });
});

afterAll(async () => {
  await ctx?.cleanup();
});

const asTheRoute = async (token: string): Promise<Seen> => {
  seen.length = 0;
  const response = await callRoute(payload, "/translator/probe/observe", token);
  expect(response.status).toBe(200);
  expect(seen).toHaveLength(1);
  return seen[0] as Seen;
};

const asThePanel = async (token: string): Promise<Seen> => {
  seen.length = 0;
  current.headers = new Headers({ authorization: `JWT ${token}` });
  await renderGuardedProbe(payload, GuardedTarget, observe, livePanelCollaborators());
  expect(seen).toHaveLength(1);
  return seen[0] as Seen;
};

const localization = () =>
  payload.config.localization as unknown as {
    fallback: boolean;
    locales: { code: string; fallbackLocale?: string }[];
  };

const THE_WORLDS = [
  ["localization.fallback true", () => undefined],
  [
    "localization.fallback false",
    () => {
      localization().fallback = false;
      return () => {
        localization().fallback = true;
      };
    },
  ],
  [
    "a default locale with its own fallbackLocale",
    () => {
      const en = localization().locales.find((locale) => locale.code === "en");
      if (en) en.fallbackLocale = "de";
      return () => {
        if (en) delete en.fallbackLocale;
      };
    },
  ],
] as const;

describe.each(THE_WORLDS)(
  "the panel answers as a route called without ?locale, with %s",
  (_name, world) => {
    it.each([
      ["an admin", () => admin],
      ["a staff user", () => staff],
    ])("for %s", async (_who, person) => {
      const restore = world();
      try {
        const route = await asTheRoute(person().token);
        const panel = await asThePanel(person().token);

        expect(route.payloadAPI).toBe("REST");
        expect(panel.payloadAPI).toBe("local");
        expect({ ...panel, payloadAPI: "REST" }).toEqual(route);
        expect(panel.searchParams).toEqual([]);
      } finally {
        restore?.();
      }
    });
  }
);

describe("the locale a gate sees", () => {
  it("is the default locale with fallback on, and null with it off, not the default locale", async () => {
    expect((await asThePanel(admin.token)).locale).toBe("en");

    const restore = THE_WORLDS[1][1]();
    try {
      const panel = await asThePanel(admin.token);
      expect(panel.locale).toBeNull();
      expect(panel.fallbackLocale).toBe(false);
    } finally {
      restore?.();
    }
  });

  it("shows an admin the hidden field the same way the route does, and a staff user theirs", async () => {
    const panelAdmin = await asThePanel(admin.token);
    const routeAdmin = await asTheRoute(admin.token);
    const panelStaff = await asThePanel(staff.token);
    const routeStaff = await asTheRoute(staff.token);

    expect(panelAdmin.internalFlag).toBe(routeAdmin.internalFlag);
    expect(panelStaff.internalFlag).toBe(routeStaff.internalFlag);
  });
});
