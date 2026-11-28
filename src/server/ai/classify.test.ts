import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { LocalCatalogue } from "../../../contracts/local-catalogue";
import { type ClassifyOutcome, type ProviderCall, classifySnapshot } from "@/server/ai/classify";

const ROOT = path.join(import.meta.dirname, "..", "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));

const catalogue = LocalCatalogue.parse(read("catalogue/locals.v1.json"));
const DEMO = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };
const snapshot = { base64: "AAAA", mimeType: "image/jpeg" as const };

/** A provider that answers with a recorded response. */
const answers = (fixture: string): ProviderCall => async () => read(fixture);

/** A provider that throws the SDK error a recorded error fixture describes. */
const fails = (fixture: string): ProviderCall => async () => {
  const error = read(fixture) as { status: number; body: { error: { message: string } } };
  throw Object.assign(new Error(error.body.error.message), { status: error.status });
};

/** A provider that never answers. */
const hangs: ProviderCall = () => new Promise(() => {});

/** The Local a player would get: a species or a family, or null for none. */
function localOf(outcome: ClassifyOutcome): string | null {
  if (outcome.status !== "classified") return null;
  if (outcome.result.speciesId !== "none") return outcome.result.speciesId;
  return outcome.result.family === "none" ? null : outcome.result.family;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("classifySnapshot", () => {
  test("Given DEMO_MODE=fixtures and the cone snapshot fixture, when classifySnapshot runs, then it returns the traffic cone's speciesId", async () => {
    const outcome = await classifySnapshot(snapshot, { catalogue, marker: { label: "traffic-cone" }, env: DEMO });
    expect(outcome.status).toBe("classified");
    if (outcome.status === "classified") expect(outcome.result.speciesId).toBe("traffic-cone");
  });

  test('Given Gemini answers 429, then Groq is used and the result has provider: "groq"', async () => {
    const outcome = await classifySnapshot(snapshot, {
      catalogue,
      marker: { label: "traffic-cone" },
      env: {},
      providers: { gemini: fails("fixtures/ai/errors/gemini-429.json"), groq: answers("fixtures/ai/groq/traffic-cone.json") },
    });
    expect(outcome).toMatchObject({ status: "classified", result: { provider: "groq", speciesId: "traffic-cone" } });
  });

  test("Given both providers time out (8 s each) or error, then it returns a developing signal, never a species or family", async () => {
    vi.useFakeTimers();
    const timedOut = classifySnapshot(snapshot, {
      catalogue,
      marker: { label: "traffic-cone" },
      env: {},
      providers: { gemini: hangs, groq: hangs },
    });
    await vi.advanceTimersByTimeAsync(16_000);
    expect(await timedOut).toEqual({ status: "developing" });
    vi.useRealTimers();

    const errored = await classifySnapshot(snapshot, {
      catalogue,
      marker: { label: "traffic-cone" },
      env: {},
      providers: { gemini: fails("fixtures/ai/errors/gemini-429.json"), groq: fails("fixtures/ai/errors/groq-429.json") },
    });
    expect(errored).toEqual({ status: "developing" });
  });

  test("Given the screen, blank-wall, people or unsafe snapshot fixtures, then no Local is returned", async () => {
    for (const label of ["screen", "blank-wall", "synthetic-people", "synthetic-unsafe"]) {
      const outcome = await classifySnapshot(snapshot, { catalogue, marker: { label }, env: DEMO });
      expect(localOf(outcome), label).toBeNull();
    }
  });

  test('The species enum sent to the model is built from the given catalogue with "none" first, and an id outside it is rejected', async () => {
    const given = catalogue.filter(
      (entry) => entry.kind === "family" || entry.id === "traffic-cone" || entry.id === "rubber-duck",
    );
    const sent: Record<string, unknown>[] = [];
    const outsideId = (fixture: string): ProviderCall => async (params) => {
      sent.push(params);
      return read(fixture);
    };
    const outcome = await classifySnapshot(snapshot, {
      catalogue: given,
      marker: { label: "potted-plant" },
      env: {},
      providers: {
        gemini: outsideId("fixtures/ai/gemini/potted-plant.json"),
        groq: outsideId("fixtures/ai/groq/potted-plant.json"),
      },
    });

    const expected = ["none", ...given.filter((entry) => entry.kind === "species").map((entry) => entry.id)];
    const gemini = sent[0] as { response_format: { schema: { properties: { speciesId: { enum: string[] } } } } };
    expect(gemini.response_format.schema.properties.speciesId.enum).toEqual(expected);
    expect(outcome.status === "classified" && outcome.result.speciesId === "potted-plant").toBe(false);
  });

  test("Given Groq names a species with family none, then the family comes from the catalogue, not the model", async () => {
    const outcome = await classifySnapshot(snapshot, {
      catalogue,
      marker: { label: "rubber-duck" },
      env: {},
      providers: { gemini: fails("fixtures/ai/errors/gemini-429.json"), groq: answers("fixtures/ai/groq/rubber-duck.json") },
    });
    const duck = catalogue.find((entry) => entry.id === "rubber-duck");
    expect(outcome).toMatchObject({ status: "classified", result: { speciesId: "rubber-duck", family: duck?.family } });
  });
});
