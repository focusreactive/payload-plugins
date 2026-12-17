const { STAND, brand } = await import(`${process.env.VIDEO_KIT}/profiles/payload-plugin/stand.mjs`);

const install = [
  "<i># install</i>",
  "pnpm add <b>@focus-reactive/payload-plugin-audit-log</b>",
  "",
  "<i>// payload.config.ts</i>",
  "plugins: [",
  "  <b>auditLogPlugin</b>({ retention: { days: 365 } }),",
  "]",
].join("\n");

export default {
  brand,
  repoRoot: STAND,
  thumbnail: { h: "Who signed in<br><b>last night?</b>", p: "Audit log for Payload", step: "failed" },
  landscape: {
    chapters: { overview: "Sign-ins and failed logins", docHistory: "Content history", agents: "Agents and live edits" },
    steps: ["intro", "overview", "signIn", "failed", "failedDetail", "docHistory", "eventDetail", "agents", "live", "exportCsv"],
    before: [
      { intro: true, dur: 2.2, chapter: "The problem" },
      {
        h: "Who signed in to your<br>Payload admin last night?",
        p: "From where? What did they change?",
        dur: 3.6,
      },
      {
        h: "Payload keeps<br>no audit log",
        p: "Not for sign-ins, edits, API keys or AI agents",
        dur: 3.4,
      },
    ],
    after: [
      { h: "Install in two minutes", code: install, dur: 5.5, chapter: "Install" },
      { end: { tags: ["Free", "MIT", "Open source"], name: "Audit log", pkg: "@focus-reactive/payload-plugin-audit-log", cta: "More free Payload plugins", sub: "Link in the description" }, dur: 10 },
    ],
  },
  short: {
    head: {},
    steps: ["signIn", "failed", "agents", "live"],
    before: [{ intro: true, dur: 1.4 }, { h: "Who signed in<br>to your Payload admin?", p: "Payload can't tell you", dur: 2.4 }],
    after: [{ end: { tags: ["Free", "MIT", "Open source"], name: "Audit log", pkg: "@focus-reactive/payload-plugin-audit-log", cta: "More free Payload plugins", sub: "Link in the description" }, dur: 3.6 }],
  },
};
