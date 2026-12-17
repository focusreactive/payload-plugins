import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [specPath, takeArg, outArg] = process.argv.slice(2);
if (!specPath || !takeArg || !outArg)
  throw new Error("usage: node thumbnail.mjs <spec.mjs> <takeDir> <out.png>");
const spec = (await import(pathToFileURL(resolve(specPath)).href)).default;
const { h, p, step } = spec.thumbnail;
const brand = spec.brand ?? {};
const logoSrc = (file) => (file ? pathToFileURL(resolve(file)).href : "");
const TAKE = resolve(takeArg);
const timeline = JSON.parse(readFileSync(join(TAKE, "timeline.json"), "utf-8"));
const { w: SW, h: SH } = timeline.size;

const start = timeline.events.find((e) => e.type === "step" && e.name === step);
if (!start) throw new Error(`no step "${step}" in the take`);
const shown = timeline.events.find((e) => e.type === "caption" && e.at >= start.at);
const framed = timeline.events.filter((e) => e.type === "frame" && e.at <= shown.at).at(-1);
const at = shown.at + 1.5;
const frame = timeline.frames.findLast((f) => f.out <= at) ?? timeline.frames[0];

const box = framed.box;
const VIEW = { w: 760, h: 620 };
const cropW = Math.min(SW, Math.max(box.x2 - box.x + 120, ((box.y2 - box.y + 120) * VIEW.w) / VIEW.h));
const cropH = (cropW * VIEW.h) / VIEW.w;
const x = Math.min(Math.max(0, (box.x + box.x2) / 2 - cropW / 2), SW - cropW);
const y = Math.min(Math.max(0, (box.y + box.y2) / 2 - cropH / 2), SH - cropH);
const z = VIEW.w / cropW;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0}
#t{position:relative;width:1280px;height:720px;overflow:hidden;background:radial-gradient(circle at 75% 40%,#2a2200 0,#0b0b0c 60%);font-family:"Arial Black","Helvetica Neue",sans-serif;color:#fff}
#shot{position:absolute;right:-40px;top:50px;width:${VIEW.w}px;height:${VIEW.h}px;overflow:hidden;border-radius:22px;border:4px solid #ffd400;box-shadow:0 0 0 10px rgba(255,212,0,.18),0 30px 80px rgba(0,0,0,.8);transform:rotate(-2deg)}
#shot img{position:absolute;left:0;top:0;width:${SW}px;height:${SH}px;transform-origin:0 0;transform:scale(${z}) translate(${-x}px,${-y}px)}
#copy{position:absolute;left:56px;top:0;bottom:0;width:600px;display:flex;flex-direction:column;justify-content:center}
h1{font-size:92px;line-height:.98;margin:0 0 26px;text-transform:uppercase;letter-spacing:-.02em;-webkit-text-stroke:3px #000;paint-order:stroke fill;text-shadow:0 6px 0 #000}
h1 b{color:#ffd400}
.duo{display:flex;align-items:center;gap:20px;margin:0 0 30px;align-self:flex-start}
.duo img{height:48px;display:block}.duo img.partner{height:38px}
.duo b{font:200 46px/.8 Inter,system-ui,sans-serif;color:#3dff8f;text-shadow:0 0 6px #3dff8f,0 0 18px #18d96b,0 0 42px #0fae55}
p{display:inline-block;align-self:flex-start;margin:0;padding:12px 22px;background:#ffd400;color:#0b0b0c;border-radius:12px;font-size:34px;text-transform:uppercase}
</style></head><body><div id="t"><div id="shot"><img src="${pathToFileURL(frame.file).href}"></div>
<div id="copy">${brand.ours && brand.partner ? `<div class="duo"><img src="${logoSrc(brand.ours)}"><b>×</b><img class="partner" src="${logoSrc(brand.partner)}"></div>` : ""}<h1>${h}</h1><p>${p}</p></div></div></body></html>`;
const htmlPath = join(TAKE, "thumbnail.html");
writeFileSync(htmlPath, html);

const require = createRequire(join(spec.repoRoot, "package.json"));
const { chromium } = require("playwright-core");
const browser = await chromium.launch({
  executablePath: spec.chrome ?? process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--force-color-profile=srgb", "--allow-file-access-from-files", "--window-size=1280,720"],
});
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(pathToFileURL(htmlPath).href);
await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
await page.locator("#t").screenshot({ path: resolve(outArg) });
await browser.close();
console.log(resolve(outArg));
