import { readFileSync } from "node:fs";

const SKILL = "/Users/<you>/.claude/skills/video";
const restore = JSON.parse(readFileSync(new URL("restore.json", import.meta.url), "utf-8"));
const credentials = { email: process.env.VIDEO_EMAIL, password: process.env.VIDEO_PASSWORD };

const tokenOf = async (request, base) => {
  const response = await request.post(`${base}/api/users/login`, { data: credentials });
  if (!response.ok()) throw new Error("login failed " + response.status());
  return (await response.json()).token;
};

export default {
  repoRoot: "/absolute/path/to/throwaway-worktree",
  base: "http://localhost:3333",
  login: tokenOf,
  async prepare(request, base) {
    const response = await request.patch(`${base}/api/page/15?locale=en&depth=0`, {
      data: restore,
      headers: { Authorization: `JWT ${await tokenOf(request, base)}` },
    });
    if (!response.ok()) throw new Error("restore failed " + response.status());
  },
  async setup(page) {
    await page.context().route(/\/logo\.svg$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: "<svg xmlns='http://www.w3.org/2000/svg'/>",
      })
    );
  },
  inject: [`${SKILL}/profiles/payload-plugin/payload.js`],
  stepsFile: "./steps.js",
  warm: ["/features", "/admin/collections/page/15"],
  start: "/admin/collections/page/15",
  intro: { h: "Plugin name<br>for Payload", p: "One line about what it does" },
  steps: ["intro", "overview", "outro"],
  output: "plugin-demo.mp4",
};
