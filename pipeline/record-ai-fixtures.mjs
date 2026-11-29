// Records real Gemini and Groq classify responses for #13. Human-run with your own keys; nothing here runs in the gate.
//
//   node --env-file=.env pipeline/record-ai-fixtures.mjs [--out <dir>] [--only gemini|groq] [--place <h3>] [<name> …]
//
// --place <h3> (#73) also sends that hex's placeFacts from fixtures/rarity/sample.v1.json, asks for a placeLore line
// made from those facts only, and saves the response as <name>-place-lore.json.
//
// Reads fixtures/snapshots/<name>.jpg (made by pipeline/prepare-snapshots.mjs) and catalogue/locals.v1.json, and
// writes each provider's raw SDK response to <out>/<provider>/<name>.json (default out: fixtures/ai). Keys come
// from GEMINI_API_KEY / GROQ_API_KEY in the environment (node's --env-file loads them; this script never reads .env).
// Models and calls: SPEC.md → AI provider (gemini-3.5-flash-lite via interactions.create; qwen/qwen3.8-27b on Groq
// with a strict json_schema).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";
import { classifyPrompt, classifySchema } from "../contracts/classify-prompt.ts";
import { ItemCategory } from "../contracts/item-category.ts";

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const GROQ_MODEL = "qwen/qwen3.8-27b";
const DEFAULT_NAMES = ["traffic-cone", "rubber-duck", "potted-plant", "post-box", "screen", "blank-wall"];

const argv = process.argv.slice(2);
let outDir = path.join("fixtures", "ai");
let only = null;
let place = null;
const names = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--out") outDir = argv[++i];
  else if (argv[i] === "--only") only = argv[++i];
  else if (argv[i] === "--place") place = argv[++i];
  else names.push(argv[i]);
}
if (names.length === 0) names.push(...DEFAULT_NAMES);

// The prompt and schema are the server's own (contracts/classify-prompt.ts, #122), built from the repo's catalogue
// and item categories, so a recording always answers the request the server sends.
const catalogue = JSON.parse(readFileSync("catalogue/locals.v1.json", "utf8"));
const species = catalogue.filter((e) => e.kind === "species");
const facts = place === null ? [] : placeFacts(place);
const prompt = classifyPrompt(species, ItemCategory.options, facts);
const schema = classifySchema(species, ItemCategory.options, facts.length > 0);

// Image input to interactions.create is only in v1beta ("The value 'image' is not supported … in v1").
const gemini = only === "groq" ? null : new GoogleGenAI({ apiKey: required("GEMINI_API_KEY"), apiVersion: "v1beta" });
const groq = only === "gemini" ? null : new Groq({ apiKey: required("GROQ_API_KEY") });

// Groq's free tier allows ~8K input tokens a minute and one snapshot request is ~2.1K, so space the Groq calls out.
const GROQ_GAP_MS = 20_000;
let firstGroqCall = true;

for (const name of names) {
  const file = path.join("fixtures", "snapshots", `${name}.jpg`);
  if (!existsSync(file)) {
    console.error(`${name}: no ${file} (make it with pipeline/prepare-snapshots.mjs)`);
    continue;
  }
  const data = readFileSync(file).toString("base64");
  if (gemini) await record("gemini", name, () => gemini.interactions.create({
    model: GEMINI_MODEL,
    input: [
      { type: "text", text: prompt },
      { type: "image", mime_type: "image/jpeg", data },
    ],
    response_format: { type: "text", mime_type: "application/json", schema },
  }));
  if (groq && !firstGroqCall) {
    console.log(`(waiting ${GROQ_GAP_MS / 1000}s for Groq's per-minute token limit)`);
    await new Promise((resolve) => setTimeout(resolve, GROQ_GAP_MS));
  }
  if (groq) firstGroqCall = false;
  if (groq) await record("groq", name, () => groq.chat.completions.create({
    model: GROQ_MODEL,
    messages: [{
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: `data:image/jpeg;base64,${data}` } },
      ],
    }],
    response_format: { type: "json_schema", json_schema: { name: "classify_result", schema, strict: true } },
    // The free tier allows 1000 output tokens a minute, and an unset max counts as the model's whole default;
    // qwen3's reasoning would also spend tokens on a lookup that needs none.
    max_completion_tokens: 300,
    reasoning_effort: "none",
  }));
}

async function record(provider, name, call) {
  const out = path.join(outDir, provider, `${name}${place === null ? "" : "-place-lore"}.json`);
  try {
    const response = await call();
    // @google/genai attaches the HTTP response headers; they're transport noise, not the API's answer.
    delete response.sdkHttpResponse;
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(response, null, 2)}\n`);
    console.log(`${provider}/${name}: ${summary(provider, response)}  → ${out}`);
  } catch (error) {
    console.error(`${provider}/${name}: FAILED ${error?.status ?? ""} ${String(error?.message ?? error).slice(0, 200)}`);
  }
}

function summary(provider, response) {
  const text = provider === "gemini" ? response?.output_text : response?.choices?.[0]?.message?.content;
  try {
    const r = JSON.parse(text);
    const lore = r.placeLore === undefined ? "" : ` placeLore="${r.placeLore}"`;
    return `speciesId=${r.speciesId} family=${r.family} isScreen=${r.isScreen} contentFlag=${r.contentFlag} confidence=${r.confidence}${lore}`;
  } catch {
    return `no JSON text found (check the saved response's shape)`;
  }
}

function placeFacts(h3) {
  const hexes = JSON.parse(readFileSync(path.join("fixtures", "rarity", "sample.v1.json"), "utf8"));
  const hex = hexes.find((entry) => entry.h3 === h3);
  if (!hex?.placeFacts?.length) {
    console.error(`${h3} has no placeFacts in fixtures/rarity/sample.v1.json`);
    process.exit(2);
  }
  return hex.placeFacts;
}

function required(key) {
  if (!process.env[key]) {
    console.error(`${key} is not set. Run with: node --env-file=.env pipeline/record-ai-fixtures.mjs`);
    process.exit(2);
  }
  return process.env[key];
}
