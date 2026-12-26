import { parseArgs } from "node:util";
import { simulate } from "./simulation.ts";

const { values } = parseArgs({
  options: {
    matches: { type: "string", default: "100" },
    seed: { type: "string", default: "12345" },
  },
});
if (!/^\d+$/.test(values.matches) || !/^\d+$/.test(values.seed))
  throw new Error("Use decimal integers");
const start = performance.now();
const report = simulate(Number(values.matches), Number(values.seed));
console.log(JSON.stringify({ ...report, seconds: (performance.now() - start) / 1000 }, null, 2));
