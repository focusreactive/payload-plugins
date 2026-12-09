import { vi } from "vitest";

export const SITE_ID = "3970e0fe-8564-4903-9a55-c5f8de49fb8b";
export const SITE_DOMAIN = "site-a.netlify.app";
export const LIVE_DEPLOY = "a".repeat(24);
export const PREVIEW_DEPLOY = "b".repeat(24);
export const OTHER_SITE_DEPLOY = "c".repeat(24);

interface Deploy {
  id: string;
  site_id: string;
  state: string;
  created_at: string;
  published_at: string | null;
  error_message?: string;
}

interface Call {
  method: string;
  url: URL;
}

const hex = (n: number) => n.toString(16).padStart(24, "0");

export const fakeNetlify = () => {
  const calls: Call[] = [];
  const titles: string[] = [];
  let failWith: { status: number; body: string } | null = null;
  let counter = 1;
  const site = {
    id: SITE_ID,
    name: "site-a",
    ssl_url: `https://${SITE_DOMAIN}`,
    admin_url: "https://app.netlify.com/sites/site-a",
    build_settings: { stop_builds: false },
    published_deploy: {
      id: LIVE_DEPLOY,
      created_at: "2026-01-01T00:00:00.000Z",
      published_at: "2026-01-01T00:01:00.000Z",
      locked: true,
    } as { id: string; created_at: string; published_at: string | null; locked: boolean },
  };
  const deploys: Deploy[] = [];
  const reset = () => {
    calls.length = 0;
    titles.length = 0;
    failWith = null;
    deploys.length = 0;
    deploys.push(
      {
        id: PREVIEW_DEPLOY,
        site_id: SITE_ID,
        state: "ready",
        created_at: "2026-01-02T00:00:00.000Z",
        published_at: null,
      },
      {
        id: LIVE_DEPLOY,
        site_id: SITE_ID,
        state: "ready",
        created_at: "2026-01-01T00:00:00.000Z",
        published_at: "2026-01-01T00:01:00.000Z",
      },
      {
        id: OTHER_SITE_DEPLOY,
        site_id: "another-site",
        state: "ready",
        created_at: "2026-01-01T00:00:00.000Z",
        published_at: null,
      }
    );
    site.published_deploy.id = LIVE_DEPLOY;
  };
  reset();

  const route = (method: string, url: URL): Response => {
    const parts = url.pathname.replace(/^\/api\/v1\//u, "").split("/");
    const [kind, first, sub, second, action] = parts;
    const ownDeploys = () => deploys.filter((deploy) => deploy.site_id === SITE_ID);
    if (kind === "sites" && first !== SITE_ID && first !== SITE_DOMAIN) {
      return new Response("Not Found", { status: 404 });
    }
    if (kind === "sites" && !sub && method === "GET") {
      return Response.json(site);
    }
    if (kind === "sites" && !sub && method === "PATCH") {
      return Response.json(site);
    }
    if (kind === "sites" && sub === "deploys" && !second && method === "GET") {
      return Response.json(ownDeploys().slice(0, Number(url.searchParams.get("per_page"))));
    }
    if (kind === "sites" && sub === "builds" && method === "POST") {
      titles.push(url.searchParams.get("title") ?? "");
      counter += 1;
      const deploy = {
        id: hex(counter),
        site_id: SITE_ID,
        state: "building",
        created_at: new Date().toISOString(),
        published_at: null,
      };
      deploys.unshift(deploy);
      return Response.json({ id: `build-${counter}`, deploy_id: deploy.id });
    }
    if (kind === "sites" && sub === "deploys" && second && method === "DELETE") {
      deploys.splice(
        deploys.findIndex((deploy) => deploy.id === second),
        1
      );
      return new Response(null, { status: 204 });
    }
    if (kind === "sites" && sub === "deploys" && action === "restore" && method === "POST") {
      site.published_deploy.id = second as string;
      return Response.json(deploys.find((deploy) => deploy.id === second));
    }
    const deploy = deploys.find((entry) => entry.id === first);
    if (kind === "deploys" && deploy && !sub && method === "GET") {
      return Response.json(deploy);
    }
    if (kind === "deploys" && deploy && sub === "cancel" && method === "POST") {
      Object.assign(deploy, { state: "error", error_message: "Canceled build" });
      return Response.json(deploy);
    }
    return new Response("Not Found", { status: 404 });
  };

  const fetchStub = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({ method, url });
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (failWith) {
      return new Response(failWith.body, { status: failWith.status });
    }
    return route(method, url);
  });

  return {
    fetchStub,
    calls,
    titles,
    deploys,
    reset,
    failNext: (status: number, body: string) => {
      failWith = { status, body };
    },
  };
};

export type FakeNetlify = ReturnType<typeof fakeNetlify>;

export class FakeLogSocket extends EventTarget {
  static lines = ["Building site", "\u001B[31mError: something failed\u001B[0m"];

  static messages: object[] | null = null;

  readonly url: string;

  constructor(url: string) {
    super();
    this.url = url;
    setTimeout(() => this.dispatchEvent(new Event("open")), 0);
  }

  send(_data: string) {
    const messages = FakeLogSocket.messages ?? FakeLogSocket.lines.map((log) => ({ log }));
    for (const message of messages) {
      this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) }));
    }
    this.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify({ type: "report", section: "building" }) })
    );
  }

  close() {
    this.dispatchEvent(new Event("close"));
  }
}
