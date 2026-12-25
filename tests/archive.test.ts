import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Taken before workspace setup. Never regenerate these values during tests.
const originals = {
  "GeneralIdea.txt": "862ec2fe18539d0d36d34138cc9d1de13c67bc7b4509ef7b48526bc62365e975",
  "Kinezi.html": "48169e320160d897da8b634ae87aceb32f2bfb06e60c77fcfc996084a0fc3bd6",
  "Odgovori na neka pitanja.txt":
    "3ec182d68d0ac075b5d0f8d6e3791fa401fc25289b4aaab131cb27c6ba425fbd",
  "PROJECT_SPEC.md": "50c68e6ab952d8c0b4f891f4275a415c931988be53724ccc83e1b70a106c3800",
  "plan.md": "cfbd7faf01bc2ef810cda70359aec981649b399829036f5c2e59c74bd30aefbe",
};

test.each(Object.entries(originals))("preserves original bytes in %s", (name, digest) => {
  const contents = readFileSync(new URL(`../docs/original/${name}`, import.meta.url));
  expect(createHash("sha256").update(contents).digest("hex")).toBe(digest);
});
