import { createHash } from "node:crypto";
import { copyFile, readFile, readdir, writeFile } from "node:fs/promises";
const output = new URL("../dist/club/", import.meta.url);
const extras = ["manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
for (const file of extras) await copyFile(new URL(file, import.meta.url), new URL(file, output));
const bundles = (await readdir(new URL("assets/", output)))
  .filter((name) => /\.(css|js)$/.test(name))
  .map((name) => `assets/${name}`);
const files = ["index.html", "club.svg", ...extras, ...bundles].sort();
const worker = await readFile(new URL("worker.js", import.meta.url), "utf8");
const hash = createHash("sha256").update(worker);
for (const file of files) hash.update(file).update(await readFile(new URL(file, output)));
await writeFile(
  new URL("sw.js", output),
  worker
    .replace('"__BUILD__"', JSON.stringify(hash.digest("hex")))
    .replace('["__FILES__"]', JSON.stringify(files.map((f) => `/${f}`))),
);
