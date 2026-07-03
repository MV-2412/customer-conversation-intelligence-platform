import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { parseDataset } from "../src/lib/parseRaw.js";
import { runPipeline } from "../src/lib/scaledownPipeline.js";

const apiKey = process.env.VITE_SCALEDOWN_API_KEY;
if (!apiKey) throw new Error("VITE_SCALEDOWN_API_KEY not set — run with: node --env-file=.env scripts/run-pipeline.mjs");

const RAW_FILES = [
  { key: "medon",         file: "public/data/raw/medon-last-500-conversations-full.json" },
  { key: "thrillophilia", file: "public/data/raw/conversations_with_messages_50.json"    },
];

const all = RAW_FILES.flatMap(({ key, file }) => {
  const arr = JSON.parse(readFileSync(file, "utf8"));
  return parseDataset(arr, key);
});

console.log(`Loaded ${all.length} conversations, running pipeline...`);

const results = await runPipeline(apiKey, all, (done, total) => {
  if (done % 25 === 0 || done === total) console.log(`  ${done}/${total}`);
});

const failed = results.filter(r => r.analysis_failed).length;
console.log(`Done. ${results.length - failed}/${results.length} succeeded.`);

mkdirSync("public/data/processed", { recursive: true });
writeFileSync("public/data/processed/analyzed.json", JSON.stringify(results, null, 2));
console.log("Wrote public/data/processed/analyzed.json");
