// The body that the chat of the admin panel sends: the server gives a date by its time zone.
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@payloadcms/ui", () => ({ useConfig: () => ({ config: {} }) }));
const { useSessionChat } = await import("../src/ui/useChatSession.js");

afterEach(() => vi.unstubAllGlobals());

it("holds the time zone of the browser", async () => {
  const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(null));
  const chat: { current?: ReturnType<typeof useSessionChat> } = {};

  vi.stubGlobal("fetch", fetchMock);

  function Chat() {
    chat.current = useSessionChat(
      { conversationId: "c-1", active: true, onRunningChange: () => {}, savedMessages: [] },
      { apiRoute: "/api", chatPath: "/content-agent/chat" }
    );

    return null;
  }

  renderToStaticMarkup(React.createElement(Chat));
  chat.current!.handleSend("Which day is it?");
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const [url, init] = fetchMock.mock.calls[0];

  expect(url).toBe("/api/content-agent/chat");
  expect(JSON.parse(String(init?.body))).toMatchObject({
    conversationId: "c-1",
    timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
});
