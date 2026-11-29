import { describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { FindInput, FindScreen } from "../api/finds";
import { developFind } from "./develop";

const input: FindInput = {
  clientId: "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c",
  snapshot: { uri: "file:///cache/ImageManipulator/snapshot.jpg", name: "snapshot.jpg", type: "image/jpeg" },
  marker: "traffic-cone",
  h3: "89195da49b7ffff",
  takenAt: "2026-11-29T01:02:03.000Z",
  simulated: true,
};

const DEVELOPING: FindScreen = { screen: "developing" };
const popout: FindScreen = { screen: "popout", local: localCone.local as Extract<FindScreen, { screen: "popout" }>["local"] };

/** A `submitFind` stand-in that answers with `answers` in turn, repeating the last one. */
function answering(...answers: FindScreen[]) {
  let call = 0;
  return vi.fn(async (sent: FindInput) => {
    void sent;
    return answers[Math.min(call++, answers.length - 1)];
  });
}

describe("developing a find (#20)", () => {
  it("retries a developing find with the same clientId and file every 3 s, at most 5 times, then says it can't reach the server", async () => {
    const submit = answering(DEVELOPING);
    const wait = vi.fn(async (ms: number) => void ms);
    const onDeveloping = vi.fn();

    const screen = await developFind(input, { submit, wait, onDeveloping });

    expect(screen).toEqual({ screen: "unreachable", text: "Can't reach the server" });
    expect(submit).toHaveBeenCalledTimes(6);
    for (const [sent] of submit.mock.calls) {
      expect(sent.clientId).toBe(input.clientId);
      expect(sent.snapshot).toBe(input.snapshot);
    }
    expect(wait.mock.calls).toEqual([[3000], [3000], [3000], [3000], [3000]]);
    expect(onDeveloping).toHaveBeenCalled();
  });

  it("stops retrying as soon as the find develops, and shows what it developed into", async () => {
    const submit = answering(DEVELOPING, DEVELOPING, popout);
    const wait = vi.fn(async (ms: number) => void ms);

    expect(await developFind(input, { submit, wait })).toEqual(popout);
    expect(submit).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);

    const miss: FindScreen = { screen: "miss", text: "Nothing stirs here… try something stranger." };
    expect(await developFind(input, { submit: answering(miss), wait })).toEqual(miss);
  });
});
