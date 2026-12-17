#!/usr/bin/env node
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [dir, slug] = process.argv.slice(2);
if (!dir || !slug) {
  console.error("usage: node package.mjs <plugin dir> <slug>");
  process.exit(1);
}

const out = join(dir, "out");
const ready = join(dirname(dir), "ready", slug);
mkdirSync(ready, { recursive: true });

const sections = Object.fromEntries(
  readFileSync(join(out, `${slug}-meta.md`), "utf8")
    .split(/^# /m)
    .filter(Boolean)
    .map((part) => {
      const [heading, ...body] = part.split("\n");
      return [heading.trim(), body.join("\n").trim() + "\n"];
    })
);
const need = (name) => {
  if (!sections[name]) throw new Error(`${slug}-meta.md has no "# ${name}" section`);
  return sections[name];
};

const files = {
  "video.mp4": `${slug}.mp4`,
  "video.srt": `${slug}.srt`,
  "thumbnail.png": `${slug}-thumbnail.png`,
  "short.mp4": `${slug}-short.mp4`,
  "short.srt": `${slug}-short.srt`,
};
for (const [to, from] of Object.entries(files)) copyFileSync(join(out, from), join(ready, to));

writeFileSync(join(ready, "video-title.txt"), need("Title (16:9)"));
writeFileSync(join(ready, "video-description.txt"), need("Description (16:9)"));
writeFileSync(join(ready, "short-title.txt"), need("Title (Short)"));
writeFileSync(join(ready, "short-description.txt"), need("Description (Short)"));
writeFileSync(join(ready, "tags.txt"), need("Tags"));

console.log(ready);
