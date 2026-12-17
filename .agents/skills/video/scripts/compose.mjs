import { createRequire } from "node:module";
import { once } from "node:events";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync, spawn } from "node:child_process";

const [specPath, takeArg, format, outArg] = process.argv.slice(2);
if (!specPath || !takeArg || !["landscape", "short"].includes(format) || !outArg)
  throw new Error("usage: node compose.mjs <spec.mjs> <takeDir> <landscape|short> <out.mp4>");
const spec = (await import(pathToFileURL(resolve(specPath)).href)).default;
const TAKE = resolve(takeArg);
const OUT = resolve(outArg);
mkdirSync(dirname(OUT), { recursive: true });
const timeline = JSON.parse(readFileSync(join(TAKE, "timeline.json"), "utf-8"));
const { w: SW, h: SH } = timeline.size;
const FPS = 60;
const layout = spec[format];

const LAYOUTS = {
  landscape: {
    viewport: { width: SW, height: SH },
    scale: 2560 / SW,
    view: { left: 0, top: 0, width: SW, height: SH },
    caption: "left:50%;bottom:48px;width:1240px;font-size:50px",
    card: { h1: 76, p: 30, code: 26 },
  },
  short: {
    viewport: { width: 1080, height: 1920 },
    scale: 1,
    view: { left: 0, top: 250, width: 1080, height: 1150 },
    caption: "left:50%;top:1450px;width:900px;font-size:64px",
    card: { h1: 92, p: 40, code: 30 },
  },
};
const L = LAYOUTS[format];

const steps = timeline.events
  .filter((e) => e.type === "step")
  .map((e, i, all) => ({ name: e.name, from: e.at, to: all[i + 1]?.at ?? timeline.duration }));
const stepRange = (name) => {
  const step = steps.find((s) => s.name === name);
  if (!step) throw new Error(`no step "${name}" in the take`);
  return step;
};

const sources = layout.steps ? layout.steps.map(stepRange) : [{ from: 0, to: timeline.duration }];
let cursor = 0;
const segments = [
  ...(layout.before ?? []).map((card) => ({ card })),
  ...sources.map(({ from, to }) => ({ from, to })),
  ...(layout.after ?? []).map((card) => ({ card })),
].map((segment) => {
  const dur = segment.card ? segment.card.dur : segment.to - segment.from;
  const placed = { ...segment, start: cursor, dur };
  cursor += dur;
  return placed;
});
const TOTAL = cursor;

const lastOf = (types, at) => {
  let found = null;
  for (const e of timeline.events) {
    if (e.at > at) break;
    if (types.includes(e.type)) found = e;
  }
  return found;
};
const previousCaption = (event) =>
  timeline.events.filter((e) => e.type === "caption" && e.at <= event.at).pop();

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k) => 1 - (1 - k) ** 3;
const HOME = layout.home ?? { x: 0.25 * SW, y: 0 };
const fit = (box) => {
  const aspect = L.view.width / L.view.height;
  const margin = 56;
  let w = Math.max(box.x2 - box.x + 2 * margin, (box.y2 - box.y + 2 * margin) * aspect, 600);
  let h = w / aspect;
  if (h > SH) [h, w] = [SH, SH * aspect];
  if (w > SW) [w, h] = [SW, SW / aspect];
  const wide = box.x2 - box.x + 2 * margin > w;
  return {
    x: clamp(wide ? box.x - margin : (box.x + box.x2) / 2 - w / 2, 0, SW - w),
    y: clamp((box.y + box.y2) / 2 - h / 2, 0, SH - h),
    w,
    h,
  };
};
const cameraAt = (at) => {
  if (format === "landscape") return { x: 0, y: 0, w: SW, h: SH };
  const frames = timeline.events.filter((e) => e.type === "frame" && e.at <= at);
  const home = fit({ x: HOME.x, y: HOME.y, x2: HOME.x + 10, y2: HOME.y + 10 });
  if (!frames.length) return home;
  const current = fit(frames.at(-1).box);
  const before = frames.length > 1 ? fit(frames.at(-2).box) : home;
  const k = ease(clamp((at - frames.at(-1).at) / 0.7, 0, 1));
  const mix = (key) => before[key] + (current[key] - before[key]) * k;
  return { x: mix("x"), y: mix("y"), w: mix("w"), h: mix("h") };
};

const frameAt = (at) => {
  const frames = timeline.frames;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].out <= at) lo = mid;
    else hi = mid - 1;
  }
  return frames[lo].file;
};

const sourceState = (at) => {
  const cap = lastOf(["caption", "hide"], at);
  const shown = cap?.type === "caption" ? cap : cap && previousCaption(cap);
  const title = lastOf(["title", "untitle"], at);
  const titleShown = title?.type === "title" ? title : title && lastOf(["title"], title.at);
  return {
    img: pathToFileURL(frameAt(at)).href,
    camera: cameraAt(at),
    caption: shown && {
      html: shown.html,
      age: at - shown.at,
      fade: cap.type === "hide" ? at - cap.at : null,
    },
    title: titleShown && {
      h: titleShown.h,
      p: titleShown.p,
      age: at - titleShown.at,
      fade: title.type === "untitle" ? at - title.at : null,
    },
  };
};

const stateAt = (t) => {
  const segment = segments.findLast((s) => s.start <= t) ?? segments[0];
  if (segment.card) return { card: segment.card, age: t - segment.start };
  return sourceState(segment.from + (t - segment.start));
};

const plain = (html) =>
  html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const cues = [];
const chapters = [];
for (const segment of segments) {
  if (segment.card) {
    if (!segment.card.code)
      cues.push({
        from: segment.start,
        to: segment.start + segment.dur,
        text: (segment.card.end
          ? [segment.card.end.name, segment.card.end.cta, segment.card.end.sub]
          : [segment.card.h, segment.card.p]
        )
          .filter(Boolean)
          .map(plain)
          .map((line, i, all) => (i < all.length - 1 && !/[.?!:]$/.test(line) ? line + "." : line))
          .join(" "),
      });
    if (segment.card.chapter) chapters.push({ name: segment.card.chapter, at: segment.start });
    continue;
  }
  const local = (at) => segment.start + clamp(at, segment.from, segment.to) - segment.from;
  const inside = timeline.events.filter((e) => e.at >= segment.from && e.at < segment.to);
  inside.forEach((e, i) => {
    if (e.type === "step" && layout.chapters?.[e.name])
      chapters.push({ name: layout.chapters[e.name], at: local(e.at) });
    if (e.type !== "caption" && e.type !== "title") return;
    const end = inside
      .slice(i + 1)
      .find((n) => ["caption", "hide", "title", "untitle", "step"].includes(n.type));
    const text =
      e.type === "caption"
        ? plain(e.html)
        : [e.h, e.p].map(plain).map((line, i) => (i === 0 && !/[.?!:]$/.test(line) ? line + "." : line)).join(" ");
    cues.push({ from: local(e.at), to: end ? local(end.at) : segment.start + segment.dur, text });
  });
}
const stamp = (s) => {
  const ms = Math.round(s * 1000);
  const pad = (n, l = 2) => String(n).padStart(l, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};
const base = OUT.replace(/\.mp4$/, "");
writeFileSync(
  `${base}.srt`,
  cues
    .filter((c) => c.to - c.from > 0.2 && c.text)
    .map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`)
    .join("\n")
);
writeFileSync(`${base}.json`, JSON.stringify({ duration: TOTAL, chapters }, null, 2));

const brand = spec.brand ?? {};
const logoSrc = (file) => (file ? pathToFileURL(resolve(file)).href : "");
const big = format === "short";
const duo = (size) =>
  brand.ours && brand.partner
    ? `<div class="duo" style="--h:${size}px"><img src="${logoSrc(brand.ours)}"><b>×</b><img class="partner" src="${logoSrc(brand.partner)}"></div>`
    : "";
const page$ = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;background:#0b0b0c;overflow:hidden}
#stage{position:relative;width:${L.viewport.width}px;height:${L.viewport.height}px;background:#0b0b0c;font-family:Inter,system-ui,sans-serif}
#view{position:absolute;left:${L.view.left}px;top:${L.view.top}px;width:${L.view.width}px;height:${L.view.height}px;overflow:hidden;background:#000}
#view img{position:absolute;left:0;top:0;width:${SW}px;height:${SH}px;transform-origin:0 0}
.big{font-family:"Arial Black","Helvetica Neue",Inter,system-ui,sans-serif;font-weight:900;text-transform:uppercase;text-align:center}
#cap{position:absolute;${L.caption};transform:translateX(-50%);color:#fff;line-height:1.12;letter-spacing:-.01em;-webkit-text-stroke:2px #000;paint-order:stroke fill;text-shadow:0 4px 0 #000,0 0 24px rgba(0,0,0,.9),0 0 48px rgba(0,0,0,.7)}
#title,#card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 60px;color:#fff}
#card{background:#0b0b0c}
#title h1,#card h1{font-size:${L.card.h1}px;margin:0 0 22px;letter-spacing:-.02em;line-height:1.02}
#title p,#card p{font-size:${L.card.p}px;color:#ffd400;margin:0}
#card pre{font:500 ${L.card.code}px/1.5 "SF Mono",Menlo,monospace;background:#16171a;border:1px solid #2a2c31;border-radius:16px;padding:28px 36px;margin:28px 0 0;color:#e6e6e6;text-align:left;white-space:pre}
#card pre b{color:#ffd400;font-weight:600}#card pre i{color:#7d8590;font-style:normal}
#head{position:absolute;left:0;right:0;top:0;height:${L.view.top}px;display:${format === "short" ? "flex" : "none"};flex-direction:column;align-items:center;justify-content:center;gap:18px}
#head h2{font-size:58px;margin:0;color:#fff;letter-spacing:-.01em;line-height:1}#head h2:empty{display:none}
.duo{display:flex;align-items:center;justify-content:center;gap:calc(var(--h) * .42)}
.duo img{height:var(--h);display:block}.duo img.partner{height:calc(var(--h) * .8)}
.duo b{font:200 calc(var(--h) * .95)/.8 Inter,system-ui,sans-serif;color:#3dff8f;text-shadow:0 0 6px #3dff8f,0 0 18px #18d96b,0 0 42px #0fae55,0 0 80px #0a8a43}
.by{position:absolute;left:0;right:0;bottom:${big ? 380 : 44}px;display:flex;justify-content:center}
#bug{position:absolute;top:12px;right:16px;display:${brand.ours && !big ? "flex" : "none"};padding:10px 18px;background:#0b0b0ce0;border:1px solid #2a2c31;border-radius:12px}
#intro{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#0b0b0c}
#intro .duo b{display:inline-block}
#end{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;background:#0b0b0c;color:#fff;font-family:Inter,system-ui,sans-serif}
#end .tags{display:flex;gap:${big ? 14 : 10}px}
#end .tags span{font:800 ${big ? 24 : 16}px Inter,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.12em;color:#c8c8c8;border:1.5px solid #3a3c41;border-radius:999px;padding:${big ? "10px 20px" : "7px 14px"}}
#end h1{font-size:${big ? 120 : 104}px;margin:${big ? "30px 0 22px" : "22px 0 16px"};letter-spacing:-.02em;line-height:.95}
#end code{font:500 ${big ? 26 : 22}px "SF Mono",Menlo,monospace;color:#9aa0a6;background:#16171a;border:1px solid #2a2c31;border-radius:12px;padding:${big ? "12px 20px" : "10px 18px"}}
#end hr{width:${big ? 160 : 120}px;border:0;border-top:2px solid #2a2c31;margin:${big ? "64px 0 44px" : "44px 0 30px"}}
#end h3{font:800 ${big ? 46 : 34}px Inter,system-ui,sans-serif;margin:0 0 ${big ? 20 : 14}px;letter-spacing:-.01em}
#end .cta{display:flex;align-items:center;gap:12px;font:900 ${big ? 28 : 21}px Inter,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:#0b0b0c;background:#ffd400;border-radius:999px;padding:${big ? "16px 30px" : "12px 24px"}}
#end .cta svg{width:${big ? 30 : 22}px;height:${big ? 30 : 22}px}
</style></head><body><div id="stage">
<div id="head">${duo(56)}<h2 class="big"></h2></div>
<div id="view"><img></div>
<div id="bug">${duo(24)}</div>
<div id="title" class="big"><h1></h1><p></p><div class="by">${duo(big ? 44 : 34)}</div></div>
<div id="cap" class="big"></div>
<div id="card"><h1 class="big"></h1><p class="big"></p><pre></pre><div class="by">${duo(big ? 44 : 34)}</div></div>
<div id="intro">${duo(big ? 110 : 120)}</div>
<div id="end"><div class="tags"></div><h1 class="big"></h1><code></code><hr><h3></h3><div class="cta"><span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M5 12l7 7 7-7"/></svg></div><div class="by">${duo(big ? 44 : 34)}</div></div>
</div><script>
const $ = (s) => document.querySelector(s);
const clamp = (v) => Math.min(1, Math.max(0, v));
const back = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const mixColor = (a, b, k) => "rgb(" + a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(",") + ")";
let capHtml = null;
const words = () => [...$("#cap").querySelectorAll(".w")];
const setCaption = (html) => {
  if (html === capHtml) return;
  capHtml = html;
  const cap = $("#cap");
  cap.innerHTML = html;
  const walker = document.createTreeWalker(cap, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const frag = document.createDocumentFragment();
    for (const part of node.textContent.split(/(\\s+)/)) {
      if (!part) continue;
      if (/^\\s+$/.test(part)) { frag.append(part); continue; }
      const w = document.createElement("span");
      w.className = "w";
      w.textContent = part;
      w.dataset.bold = node.parentElement.closest("b") ? "1" : "";
      frag.append(w);
    }
    node.replaceWith(frag);
  }
};
let imgSrc = null;
window.render = async (s, head) => {
  $("#head h2").innerHTML = head.h ?? "";
  const intro = $("#intro");
  intro.style.display = s.card?.intro ? "flex" : "none";
  if (s.card?.intro) {
    $("#card").style.display = "none";
    const [ours, x, partner] = intro.querySelector(".duo").children;
    const k = back(clamp(s.age / 0.5));
    ours.style.opacity = partner.style.opacity = clamp(s.age / 0.3);
    ours.style.transform = "translateX(" + (1 - k) * -80 + "px)";
    partner.style.transform = "translateX(" + (1 - k) * 80 + "px)";
    const kx = clamp((s.age - 0.35) / 0.3);
    x.style.opacity = kx;
    x.style.transform = "scale(" + (0.4 + 0.6 * back(kx)) + ")";
    return;
  }
  const end = $("#end");
  end.style.display = s.card?.end ? "flex" : "none";
  if (s.card?.end) {
    $("#card").style.display = "none";
    const e = s.card.end;
    end.querySelector(".tags").innerHTML = (e.tags ?? []).map((t) => "<span>" + t + "</span>").join("");
    end.querySelector("h1").innerHTML = e.name;
    end.querySelector("code").textContent = e.pkg ?? "";
    end.querySelector("code").style.display = e.pkg ? "block" : "none";
    end.querySelector("h3").innerHTML = e.cta ?? "";
    end.querySelector(".cta span").innerHTML = e.sub ?? "";
    const show = (sel, from) => {
      const k = clamp((s.age - from) / 0.35);
      const el = end.querySelector(sel);
      el.style.opacity = k;
      el.style.transform = "translateY(" + (1 - back(k)) * 24 + "px)";
    };
    show(".tags", 0); show("h1", 0.12); show("code", 0.3); show("hr", 0.5); show("h3", 0.7); show(".cta", 0.9);
    end.querySelector(".cta svg").style.transform = "translateY(" + Math.abs(Math.sin(Math.max(0, s.age - 1.3) * Math.PI * 1.4)) * 5 + "px)";
    return;
  }
  const card = $("#card");
  card.style.display = s.card ? "flex" : "none";
  if (s.card) {
    const k = clamp(s.age / 0.35);
    const h1 = card.querySelector("h1"), p = card.querySelector("p"), pre = card.querySelector("pre");
    h1.innerHTML = s.card.h || "";
    p.innerHTML = s.card.p || "";
    pre.innerHTML = s.card.code || "";
    pre.style.display = s.card.code ? "block" : "none";
    h1.style.opacity = k;
    h1.style.transform = "translateY(" + (1 - back(k)) * 30 + "px)";
    const kp = clamp((s.age - 0.45) / 0.35);
    p.style.opacity = kp;
    pre.style.opacity = clamp((s.age - 0.25) / 0.35);
    return;
  }
  if (s.img !== imgSrc) {
    imgSrc = s.img;
    const img = $("#view img");
    img.src = s.img;
    await img.decode();
  }
  const view = ${JSON.stringify(L.view)};
  const z = view.width / s.camera.w;
  $("#view img").style.transform = "scale(" + z + ") translate(" + -s.camera.x + "px," + -s.camera.y + "px)";
  const title = $("#title");
  title.style.display = s.title ? "flex" : "none";
  let shownTitle = 0;
  if (s.title) {
    title.querySelector("h1").innerHTML = s.title.h;
    title.querySelector("p").innerHTML = s.title.p;
    shownTitle = s.title.fade == null ? clamp(s.title.age / 0.6) : 1 - clamp(s.title.fade / 0.6);
    title.style.opacity = shownTitle;
  }
  $("#bug").style.opacity = 1 - shownTitle;
  const cap = $("#cap");
  if (!s.caption) { cap.style.opacity = 0; return; }
  setCaption(s.caption.html);
  const a = s.caption.age;
  cap.style.opacity = s.caption.fade == null ? clamp(a / 0.18) : 1 - clamp(s.caption.fade / 0.18);
  cap.style.transform = "translateX(-50%) scale(" + (0.85 + 0.15 * back(clamp(a / 0.22))) + ")";
  words().forEach((w, i) => {
    const k = clamp((a - 0.25 - i * 0.33) / 0.22);
    w.style.color = w.dataset.bold
      ? mixColor([140, 116, 0], [255, 212, 0], k)
      : mixColor([138, 138, 138], [255, 255, 255], k);
  });
};
</script></body></html>`;
const htmlPath = join(TAKE, `compose-${format}.html`);
writeFileSync(htmlPath, page$);

const require = createRequire(join(spec.repoRoot, "package.json"));
const { chromium } = require("playwright-core");
let browser;
let page;
let cdp;
const launch = async () => {
  await browser?.close().catch(() => null);
  browser = await chromium.launch({
    executablePath: spec.chrome ?? process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: [
      "--force-color-profile=srgb",
      "--hide-scrollbars",
      "--allow-file-access-from-files",
      `--window-size=${L.viewport.width},${L.viewport.height}`,
      `--force-device-scale-factor=${L.scale}`,
    ],
  });
  const context = await browser.newContext({ viewport: L.viewport, deviceScaleFactor: L.scale });
  page = await context.newPage();
  await page.goto(pathToFileURL(htmlPath).href);
  cdp = await context.newCDPSession(page);
};
await launch();

const head = layout.head ?? { h: "", p: "" };
const frameAt$ = async (f, attempt = 1) => {
  try {
    await page.evaluate(([state, h]) => window.render(state, h), [stateAt(f / FPS), head]);
    const shot = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 92,
      optimizeForSpeed: true,
    });
    return shot.data;
  } catch (error) {
    if (attempt >= 5) throw error;
    console.error(`frame ${f}: ${error.message.split("\n")[0]}, retry ${attempt}`);
    if (/closed|crash/i.test(error.message)) await launch();
    else await new Promise((done) => setTimeout(done, 200 * attempt));
    return frameAt$(f, attempt + 1);
  }
};
if (process.env.STILLS) {
  for (const at of process.env.STILLS.split(",").map(Number)) {
    writeFileSync(`${base}-still-${at}.jpg`, Buffer.from(await frameAt$(Math.round(at * FPS)), "base64"));
  }
  await browser.close();
  process.exit(0);
}
const silent = `${base}.video.mp4`;
const encoder = spawn(
  "ffmpeg",
  [
    ...["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg"],
    ...["-i", "-", "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-tune", "animation"],
    ...["-pix_fmt", "yuv420p", "-movflags", "+faststart", silent],
  ],
  { stdio: ["pipe", "inherit", "inherit"] }
);
const frameCount = Math.round(TOTAL * FPS);
const started = Date.now();
for (let f = 0; f < frameCount; f++) {
  const data = await frameAt$(f);
  if (!encoder.stdin.write(Buffer.from(data, "base64"))) await once(encoder.stdin, "drain");
  if (f % (FPS * 10) === 0)
    console.error(`frame ${f}/${frameCount}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
encoder.stdin.end();
await once(encoder, "close");
await browser.close();

if (spec.music) {
  const fadeOut = Math.max(0, TOTAL - 2.5).toFixed(2);
  execFileSync("ffmpeg", [
    ...["-v", "error", "-y", "-i", silent, "-stream_loop", "-1", "-i", resolve(spec.music)],
    ...["-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k"],
    ...["-af", `volume=${spec.musicVolume ?? 0.3},afade=t=in:d=1,afade=t=out:st=${fadeOut}:d=2.5`],
    ...["-t", TOTAL.toFixed(3), "-movflags", "+faststart", OUT],
  ]);
} else renameSync(silent, OUT);
console.log(JSON.stringify({ out: OUT, duration: TOTAL, frames: frameCount, chapters }));
