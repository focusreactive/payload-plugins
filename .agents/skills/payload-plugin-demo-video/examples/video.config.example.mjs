import { readFileSync } from "node:fs";

const restore = JSON.parse(readFileSync(new URL("restore.json", import.meta.url), "utf-8"));

export default {
  repoRoot: "/absolute/path/to/throwaway-worktree",
  base: "http://localhost:3333",
  email: process.env.VIDEO_EMAIL,
  password: process.env.VIDEO_PASSWORD,
  stepsFile: "./steps.js",
  async prepare(request, base) {
    const login = await request.post(`${base}/api/users/login`, {
      data: { email: process.env.VIDEO_EMAIL, password: process.env.VIDEO_PASSWORD },
    });
    const { token } = await login.json();
    const response = await request.patch(`${base}/api/page/15?locale=en&depth=0`, {
      data: restore,
      headers: { Authorization: `JWT ${token}` },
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
  warm: ["/features", "/admin/collections/page/15"],
  start: "/admin/collections/page/15",
  intro: { h: "Plugin name<br>for Payload", p: "One line about what it does" },
  steps: ["intro", "overview", "outro"],
  output: "plugin-demo.mp4",
};
