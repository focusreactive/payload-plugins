import type { Mock } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MEDIA_API_TIME_LIMIT_MS,
  createAdminEditChannel,
} from "../../src/client/inlineEditing/adminEditChannel";
import { endpointsOf } from "../../src/client/inlineEditing/editRoutes";
import {
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_MEDIA_OPTIONS_PATH,
  VE_RICH_TEXT_VALUE_PATH,
} from "../../src/shared/protocol";

import {
  ADMIN_ORIGIN,
  postFromAdmin,
  restorePreviewWindow,
  stubAdminWindow,
} from "../support/previewWindow";

const API = "https://cms.example.com/api";

type Sent = { type: string; path: string; body: unknown; requestId: string };

describe("the calls of a framed page to the API of Payload", () => {
  const postToAdmin = vi.fn();
  let fetchApi: Mock;
  let stop: () => void;
  let admin: { postMessage: typeof postToAdmin };

  const sent = () => postToAdmin.mock.calls.map(([message]) => message as Sent);

  beforeEach(() => {
    vi.useFakeTimers();
    postToAdmin.mockClear();
    admin = { postMessage: postToAdmin };
    stubAdminWindow(admin);
    fetchApi = vi.fn(() => Promise.resolve({ json: () => Promise.resolve({}), ok: true }));
    vi.stubGlobal("fetch", fetchApi);
    const channel = createAdminEditChannel(window, () => ADMIN_ORIGIN);
    stop = channel.dispose;
    Object.assign(window, { __endpoints: endpointsOf(channel, () => API, window) });
  });

  afterEach(() => {
    stop();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const endpoints = () =>
    (window as unknown as { __endpoints: ReturnType<typeof endpointsOf> }).__endpoints;

  it("asks the admin window, never calls the API, and returns what the admin answers", async () => {
    const reply = endpoints().ofThePage.post(VE_RICH_TEXT_VALUE_PATH, { key: "body" });
    const [request] = sent();

    expect(request).toMatchObject({
      body: { key: "body" },
      path: VE_RICH_TEXT_VALUE_PATH,
      type: VE_ENDPOINT_REQUEST_TYPE,
    });
    postFromAdmin(
      {
        answer: { value: 1 },
        ok: true,
        requestId: request?.requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      },
      { source: admin }
    );

    await expect(reply).resolves.toEqual({ answer: { value: 1 }, ok: true });
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("lists media through the admin too", async () => {
    const listed = endpoints().mediaApiOfThePage.list({
      collectionSlug: "page",
      docId: "5",
      key: "image",
      kind: "collection",
      page: 1,
      search: "",
    });
    const [request] = sent();

    expect(request).toMatchObject({ path: VE_MEDIA_OPTIONS_PATH });
    postFromAdmin(
      {
        answer: { docs: [] },
        ok: true,
        requestId: request?.requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      },
      { source: admin }
    );

    await expect(listed).resolves.toMatchObject({ ok: true });
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("carries the refusal of the admin to the caller", async () => {
    const reply = endpoints().ofThePage.post(VE_RICH_TEXT_VALUE_PATH, {});
    postFromAdmin(
      {
        answer: { reason: "no" },
        ok: false,
        requestId: sent()[0]?.requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      },
      { source: admin }
    );

    await expect(reply).resolves.toMatchObject({ ok: false });
  });

  it("gives an error reply, not a hang, when the admin never answers", async () => {
    const reply = endpoints().ofThePage.post(VE_RICH_TEXT_VALUE_PATH, {});

    await vi.advanceTimersByTimeAsync(MEDIA_API_TIME_LIMIT_MS + 2000);

    await expect(reply).resolves.toMatchObject({ ok: false });
    expect(fetchApi).not.toHaveBeenCalled();
  });

  it("ignores an answer from a window that is not the admin", async () => {
    const reply = endpoints().ofThePage.post(VE_RICH_TEXT_VALUE_PATH, {});
    postFromAdmin(
      { answer: {}, ok: true, requestId: sent()[0]?.requestId, type: VE_ENDPOINT_ANSWER_TYPE },
      { source: { postMessage: vi.fn() } }
    );
    await vi.advanceTimersByTimeAsync(MEDIA_API_TIME_LIMIT_MS + 2000);

    await expect(reply).resolves.toMatchObject({ ok: false });
  });

  it("calls the API itself when nothing frames the page", async () => {
    restorePreviewWindow();

    await endpoints().ofThePage.post(VE_RICH_TEXT_VALUE_PATH, {});

    expect(fetchApi).toHaveBeenCalledTimes(1);
    expect(postToAdmin).not.toHaveBeenCalled();
  });
});
