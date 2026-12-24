import { vi } from "vitest";

export const SITE = "http://127.0.0.1:3999";
export const OTHER_SITE = "http://other.test";

type Call = { url: string; method: string; headers: Headers; body?: string; redirect?: string };

const page = (title: string) =>
  `<!doctype html><html><head><title>${title}</title></head><body><h1>${title}</h1></body></html>`;

export const fakeSite = () => {
  const calls: Call[] = [];
  const fetchStub = vi.fn(async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({
      url: url.href,
      method: init.method ?? "GET",
      headers: new Headers(init.headers),
      body: typeof init.body === "string" ? init.body : undefined,
      redirect: init.redirect,
    });
    if (url.pathname === "/moved" || url.pathname === "/pages/moved") {
      return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/admin" } });
    }
    if (url.pathname === "/big") {
      let sent = 0;
      return new Response(
        new ReadableStream({
          pull(controller) {
            sent += 1;
            controller.enqueue(new Uint8Array(1024 * 1024));
            if (sent >= 200) {
              controller.close();
            }
          },
        }),
        { headers: { "content-type": "application/octet-stream" } }
      );
    }
    if (url.pathname.startsWith("/pages/")) {
      const doc = init.body
        ? (JSON.parse(String(init.body)) as { doc: { title?: string } }).doc
        : null;
      return new Response(page(doc ? `Unsaved ${doc.title}` : "Saved page"), {
        headers: { "content-type": "text/html; charset=utf-8", "x-preview-base": "../../nyc/" },
      });
    }
    return new Response(`/* ${url.pathname} */`, {
      headers: { "content-type": "text/css", "set-cookie": "site=1", etag: '"abc"' },
    });
  });
  return { calls, fetchStub, reset: () => (calls.length = 0) };
};
