(() => {
  const d = window.__d;
  const LIST = "/admin/collections/audit-events?limit=10&sort=-occurredAt" + "&columns=%5B%22occurredAt%22%2C%22action%22%2C%22actor.type%22%2C%22actor.label%22%2C%22target.slug%22%2C%22target.label%22%2C%22via%22%5D";
  const COLUMNS = "&columns=" + encodeURIComponent(JSON.stringify(["occurredAt", "action", "ip", "userAgent"]));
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
      await d.title("Audit log<br>for Payload CMS", "Every sign-in, every change, every actor", 3000);
      await d.go(LIST, listReady);
      await d.untitle();
    },

    async overview() {
      await d.spot(firstRows(8), "Every action in your <b>Payload admin</b>");
    },

    async signIn() {
      await d.go("/admin/collections/audit-events/383", detailReady);
      await d.spot([d.field("ip"), d.field("userAgent")], "Every <b>sign-in</b>, with IP and browser");
    },

    async failed() {
      await d.go(LIST.split("&columns=")[0] + COLUMNS + where([["action", "equals", "auth.login_failed"]]), listReady);
      await d.spot(firstRows(8), "<b>Failed sign-ins</b>: spot brute force");
      const column = (label) => {
        const index = [...document.querySelectorAll("table thead th")].findIndex(
          (th) => th.textContent.trim().toLowerCase() === label
        );
        return firstRows(8).map((row) => row.children[index]);
      };
      await d.spot([...column("ip"), ...column("user agent")], "8 tries from <b>one IP</b> in under 2 minutes");
    },

    async failedDetail() {
      const response = await fetch(
        "/api/audit-events?depth=0&limit=1&sort=-occurredAt&where[action][equals]=auth.login_failed",
        { credentials: "include" }
      );
      const id = (await response.json()).docs[0].id;
      await d.go("/admin/collections/audit-events/" + id, detailReady);
      await d.spot([d.field("userAgent"), d.field("metadata")], "The typed email is <b>never stored</b>");
    },

    async docHistory() {
      await d.go(
        LIST +
          where([
            ["target.docId", "equals", "59"],
            ["target.slug", "equals", "page"],
          ]),
        listReady
      );
      await d.spot(firstRows(6), "Content edits too: <b>who and when</b>", 4600);
    },

    async eventDetail() {
      await d.go("/admin/collections/audit-events/221", detailReady);
      await d.spot([d.field("changes")], "Exactly <b>which fields</b> changed", 4600);
    },

    async agents() {
      await d.go(LIST + where([["actor.type", "equals", "agent"]]), listReady);
      await d.spot(
        d.col("actor__label").slice(0, 6).concat(d.col("actor__type").slice(0, 6)),
        "<b>AI agents</b> and API keys are actors too"
      );
    },

    async live() {
      const before = await latestId();
      await d.go("/admin/collections/page/59", () => document.querySelector("#field-title"));
      const input = document.querySelector("#field-title");
      d.hideCaption();
      d.frame(input.closest(".field-type") || input);
      await d.caption("Edit a page…", 1100);
      await d.type(input, " plans");
      const typed = Date.now();
      await d.sleep(400);
      await d.waitFor(
        () => {
          const status = document.querySelector(".doc-controls")?.innerText ?? "";
          return !status.includes("Saving") && status.includes("Revert to published");
        },
        90000
      );
      (window.__cuts = window.__cuts || []).push([typed + 700, Date.now()]);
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
      await d.spot(firstRows(1), "Edit, publish, <b>logged instantly</b>");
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

  return Object.keys(window.__steps);
})();
