(() => {
  const d = window.__d;
  const LIST = "/admin/collections/audit-events?limit=10&sort=-occurredAt";
  const where = (pairs) =>
    pairs
      .map(([f, op, v], i) => `&where[or][0][and][${i}][${f}][${op}]=${encodeURIComponent(v)}`)
      .join("");
  const listReady = () => document.querySelector("table tbody tr");
  const detailReady = () => document.querySelector("#field-changes");
  const firstRows = (n) => d.rows().slice(0, n);
  const latestId = async () =>
    (
      await (
        await fetch("/api/audit-events?depth=0&limit=1&sort=-occurredAt", {
          credentials: "include",
        })
      ).json()
    ).docs[0]?.id;

  window.__steps = {
    async intro() {
      await d.title("Audit log<br>for Payload", "Who changed what and when", 3000);
      await d.go(LIST, listReady);
      await d.untitle();
    },

    async overview() {
      await d.spot(
        d.col("actor__type").slice(0, 7),
        "Every change: <b>people, AI agents</b> and scripts"
      );
    },

    async eventDetail() {
      await d.go("/admin/collections/audit-events/52", detailReady);
      await d.spot(
        [d.field("changes"), d.field("ip"), d.field("userAgent")],
        "What changed, <b>from which IP</b> and browser"
      );
    },

    async docHistory() {
      await d.go(
        LIST +
          where([
            ["target.docId", "equals", "55"],
            ["target.slug", "equals", "page"],
          ]),
        listReady
      );
      await d.spot(firstRows(6), "The <b>full history</b> of any page");
    },

    async agents() {
      await d.go(LIST + where([["actor.type", "equals", "agent"]]), listReady);
      await d.spot(
        d.col("actor__label").slice(0, 6).concat(d.col("actor__type").slice(0, 6)),
        "<b>AI agent</b> edits over MCP too"
      );
    },

    async security() {
      await d.go("/admin/collections/audit-events/71", detailReady);
      await d.spot(
        [d.field("ip"), d.field("userAgent"), d.field("metadata")],
        "<b>Brute-force</b> sign-ins caught"
      );
    },

    async live() {
      const before = await latestId();
      await d.go("/admin/collections/page/57", () => document.querySelector("#field-title"));
      const input = document.querySelector("#field-title");
      d.hideCaption();
      d.frame(input.closest(".field-type") || input);
      await d.caption("Edit a page…", 1100);
      await d.type(input, " 2027");
      await d.sleep(400);
      await d.waitFor(
        () =>
          !document.body.textContent.includes("Saving") &&
          document.body.textContent.includes("Revert to published")
      );
      await d.sleep(250);
      const btn = [...document.querySelectorAll("button")].find(
        (b) => b.textContent.trim() === "Publish changes"
      );
      d.frame(btn);
      await d.caption("…<b>publish</b>", 700);
      await d.click(btn);
      d.hideCursor();
      const clicked = Date.now();
      while (Date.now() - clicked < 20000 && (await latestId()) === before) await d.sleep(250);
      await d.go(LIST, listReady);
      (window.__cuts = window.__cuts || []).push([clicked + 400, Date.now()]);
      await d.spot(firstRows(1), "It's in the log <b>instantly</b>");
    },

    async exportCsv() {
      const link = [...document.querySelectorAll("a")].find(
        (a) => a.textContent.trim() === "Export CSV"
      );
      const ndjson = [...document.querySelectorAll("a")].find(
        (a) => a.textContent.trim() === "Export NDJSON"
      );
      await d.spot([link, ndjson], "<b>Export</b> to CSV / NDJSON");
      d.unframe();
      link.addEventListener("click", (e) => e.preventDefault(), { once: true, capture: true });
      await d.click(link);
      d.hideCursor();
      await fetch(link.href, { credentials: "include" });
      await d.go(LIST + "&page=1&x=" + Date.now(), listReady);
      await d.spot(firstRows(1), "<b>Read-only.</b> Even exports are logged");
      d.unframe();
      d.hideCaption();
    },

    async outro() {
      await d.title("payload-plugin-audit-log", "@focus-reactive · open source", 3000);
    },
  };

  window.__run = (names) => {
    document.documentElement.dataset.dir = "running";
    window.__log = [];
    (async () => {
      for (const n of names) {
        try {
          await window.__steps[n]();
          window.__log.push(n + ": ok");
        } catch (e) {
          window.__log.push(n + ": " + e);
        }
      }
      document.documentElement.dataset.dir = "done";
    })();
    return "started";
  };
  return Object.keys(window.__steps);
})();
