import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const [configPath, outArg] = process.argv.slice(2);
if (!configPath || !outArg) throw new Error("usage: node record.mjs <video.config.mjs> <outDir>");
const config = (await import(pathToFileURL(resolve(configPath)).href)).default;
const OUT = resolve(outArg);
const FRAMES = join(OUT, "frames");
rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });

const { width: VW, height: VH } = config.viewport ?? { width: 1440, height: 900 };
const require = createRequire(join(config.repoRoot, "package.json"));
const { chromium } = require("playwright-core");

const browser = await chromium.launch({
  executablePath: config.chrome ?? process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: [
    "--force-color-profile=srgb",
    "--hide-scrollbars",
    `--window-size=${VW},${VH}`,
    "--force-device-scale-factor=2",
  ],
});
const context = await browser.newContext({
  viewport: { width: VW, height: VH },
  deviceScaleFactor: 2,
  colorScheme: config.colorScheme ?? "dark",
});
const page = await context.newPage();
await page.exposeBinding("__pw", async (_src, op, a, b) => {
  if (op === "type") return page.keyboard.type(a, { delay: b ?? 70 });
  if (op === "press") return page.keyboard.press(a);
  if (op === "down") return page.keyboard.down(a);
  if (op === "up") return page.keyboard.up(a);
  if (op === "move") return page.mouse.move(a, b, { steps: 12 });
  if (op === "click") {
    await page.mouse.move(a, b, { steps: 8 });
    return page.mouse.click(a, b);
  }
  if (op === "dblclick") return page.mouse.dblclick(a, b);
});

if (config.login) await config.login(page.request, config.base);
if (config.prepare) await config.prepare(page.request, config.base);
if (config.setup) await config.setup(page);

for (const path of config.warm ?? [])
  await page.goto(config.base + path, { waitUntil: "networkidle", timeout: 120000 });
await page.goto(config.base + config.start, { waitUntil: "networkidle" });
await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
const director = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "director.js"),
  "utf-8"
);
const fromConfig = (file) => readFileSync(resolve(dirname(resolve(configPath)), file), "utf-8");
await page.evaluate(director);
if (config.clean)
  await page.addStyleTag({
    content: "#__dir .cap,#__dir .title h1,#__dir .title p{visibility:hidden!important}",
  });
for (const file of config.inject ?? []) await page.evaluate(fromConfig(file));
await page.evaluate(fromConfig(config.stepsFile));
await page.evaluate(() => document.scrollingElement.scrollTo({ top: 0 }));
if (config.intro) {
  await page.evaluate(({ h, p }) => {
    const t = document.querySelector("#__dir .title");
    t.style.transition = "none";
    t.querySelector("h1").innerHTML = h;
    t.querySelector("p").textContent = p;
    t.classList.add("show");
    void t.offsetWidth;
    t.style.transition = "";
  }, config.intro);
}
await page.waitForTimeout(800);

const cdp = await context.newCDPSession(page);
const frames = [];
const writes = [];
let n = 0;
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => null);
  const file = join(FRAMES, String(n++).padStart(6, "0") + ".jpg");
  frames.push({ file, t: metadata.timestamp });
  writes.push(writeFile(file, Buffer.from(data, "base64")));
});
await cdp.send("Page.startScreencast", {
  format: "jpeg",
  quality: 92,
  everyNthFrame: 1,
  maxWidth: VW * 2,
  maxHeight: VH * 2,
});

await page.evaluate((names) => __run(names), config.steps);
await page.waitForFunction(() => document.documentElement.dataset.dir === "done", null, {
  timeout: 600000,
  polling: 200,
});
const endT = Date.now() / 1000;
await page.waitForTimeout(300);
await cdp.send("Page.stopScreencast");
await Promise.all(writes);
const log = await page.evaluate(() => window.__log);
const marks = await page.evaluate(() => window.__tl || []);
const rawCuts = (await page.evaluate(() => window.__cuts || []))
  .map(([a, b]) => [a / 1000, b / 1000])
  .sort((x, y) => x[0] - y[0]);
await browser.close();

const cuts = [];
for (const c of rawCuts) {
  const last = cuts[cuts.length - 1];
  if (last && c[0] <= last[1]) last[1] = Math.max(last[1], c[1]);
  else cuts.push([...c]);
}
const inCut = (t) => cuts.some(([a, b]) => t >= a && t < b);
const kept = frames.filter((f) => !inCut(f.t));
let out = 0;
for (let i = 0; i < kept.length; i++) {
  const next = i + 1 < kept.length ? kept[i + 1].t : endT;
  const gap = cuts.find(([a]) => a > kept[i].t && a <= next);
  kept[i].out = out;
  kept[i].dur = Math.max((gap ? gap[0] : next) - kept[i].t, 0.001);
  out += kept[i].dur;
}
const lines = kept.flatMap((f) => [`file '${f.file}'`, `duration ${f.dur.toFixed(4)}`]);
lines.push(`file '${kept[kept.length - 1].file}'`);
const toOut = (wall) => {
  let lo = 0;
  let hi = kept.length - 1;
  if (wall < kept[0].t) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (kept[mid].t <= wall) lo = mid;
    else hi = mid - 1;
  }
  return kept[lo].out + Math.min(wall - kept[lo].t, kept[lo].dur);
};
writeFileSync(
  join(OUT, "timeline.json"),
  JSON.stringify({
    size: { w: VW, h: VH },
    duration: out,
    frames: kept.map((f) => ({ file: f.file, out: f.out, dur: f.dur })),
    events: marks.map(({ t, ...rest }) => ({ ...rest, at: toOut(t / 1000) })),
  })
);
const list = join(OUT, "frames.txt");
writeFileSync(list, lines.join("\n"));
const mp4 = join(OUT, config.output ?? "demo.mp4");
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-f",
  "concat",
  "-safe",
  "0",
  "-i",
  list,
  "-vf",
  `fps=60,scale=${Math.round((VW * 4) / 3)}:${Math.round((VH * 4) / 3)}:flags=lanczos,format=yuv420p`,
  "-c:v",
  "libx264",
  "-crf",
  "16",
  "-preset",
  "slow",
  "-tune",
  "animation",
  "-movflags",
  "+faststart",
  mp4,
]);
console.log(
  JSON.stringify({ log, frames: frames.length, kept: kept.length, cuts: cuts.length, mp4 })
);
