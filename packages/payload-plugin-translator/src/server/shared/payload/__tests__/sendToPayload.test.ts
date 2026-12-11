import { describe, expect, it } from "vitest";

import { AUTO_TRANSLATE_SKIP_CONTEXT_KEY } from "../../../../types/AutoTranslateContext.js";
import type { ApprovedWrite } from "../ApprovedWrite.js";
import { sendToPayload } from "../sendToPayload.js";
import { payloadWithBoth } from "./fixtures/payloadWithBoth.js";

const DATA = { title: "Kopf" } as unknown as ApprovedWrite;
const DRAFT = { locale: "de", fallbackLocale: "en", draft: true, autosave: false } as const;
const PUBLISH = { locale: "de", publishSpecificLocale: "de" } as const;
const USER = { id: "u1", collection: "users" };

describe("sendToPayload — the write, by kind", () => {
  it("writes a collection document with update, and never calls updateGlobal", async () => {
    const { payload, calls, called } = payloadWithBoth();

    await sendToPayload({
      payload,
      document: { kind: "collection", collection: "header", id: "a" },
      scope: { transactionID: 7 },
      requester: USER,
      data: DATA,
      where: DRAFT,
    });

    expect(calls.map((c) => c.api)).toStrictEqual(["update"]);
    expect(called("update")[0]?.args).toMatchObject({
      collection: "header",
      id: "a",
      data: DATA,
      locale: "de",
      fallbackLocale: "en",
      draft: true,
      overrideAccess: false,
      user: USER,
      req: { transactionID: 7 },
      context: { [AUTO_TRANSLATE_SKIP_CONTEXT_KEY]: true },
    });
  });

  it("writes a global with updateGlobal, in the same locale terms, and never calls update", async () => {
    const { payload, calls, called } = payloadWithBoth();

    await sendToPayload({
      payload,
      document: { kind: "global", global: "header" },
      scope: {},
      requester: USER,
      data: DATA,
      where: DRAFT,
    });

    expect(calls.map((c) => c.api)).toStrictEqual(["updateGlobal"]);
    expect(called("updateGlobal")[0]?.args).toMatchObject({
      slug: "header",
      data: DATA,
      locale: "de",
      fallbackLocale: "en",
      draft: true,
      overrideAccess: false,
      user: USER,
      context: { [AUTO_TRANSLATE_SKIP_CONTEXT_KEY]: true },
    });
    expect(called("updateGlobal")[0]?.args).not.toHaveProperty("id");
  });

  it("publishes one locale of a global with publishSpecificLocale", async () => {
    const { payload, called } = payloadWithBoth();

    await sendToPayload({
      payload,
      document: { kind: "global", global: "header" },
      scope: {},
      requester: null,
      data: { _status: "published" } as unknown as ApprovedWrite,
      where: PUBLISH,
    });

    expect(called("updateGlobal")[0]?.args).toMatchObject({
      publishSpecificLocale: "de",
      locale: "de",
      data: { _status: "published" },
    });
  });

  it("leaves the write unchecked when nobody is named", async () => {
    const { payload, called } = payloadWithBoth();

    await sendToPayload({
      payload,
      document: { kind: "global", global: "header" },
      scope: {},
      requester: null,
      data: DATA,
      where: DRAFT,
    });

    expect(called("updateGlobal")[0]?.args).not.toHaveProperty("overrideAccess");
    expect(called("updateGlobal")[0]?.args).not.toHaveProperty("user");
  });
});
