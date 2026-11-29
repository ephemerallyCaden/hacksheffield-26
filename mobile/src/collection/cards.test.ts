import { describe, expect, it } from "vitest";
import type { ApiClient } from "../api/client";
import { createQueue, type Card, type QueueStore, type QueuedSnapshot } from "../queue/queue";
import { collectionCards } from "./cards";

function snapshot(clientId: string, marker: string): QueuedSnapshot {
  return {
    clientId,
    snapshotUri: `file:///cache/ImageManipulator/${clientId}.jpg`,
    marker,
    h3: "89195da49b7ffff",
    takenAt: "2026-11-28T14:05:00Z",
    simulated: true,
    offline: true,
  };
}

const failed: Card = { ...snapshot("3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c", "traffic-cone"), state: "failed" };
const waiting: Card = { ...snapshot("7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e", "duck"), state: "undeveloped" };

describe("failed cards in the collection", () => {
  it("a `failed` card is shown in the collection with an error state", () => {
    const { saved } = collectionCards([waiting, failed]);

    expect(saved.find((print) => print.clientId === failed.clientId)).toMatchObject({ title: "Couldn't develop", error: true });
    expect(saved.find((print) => print.clientId === waiting.clientId)).toMatchObject({ error: false });
  });

  it("size() and the undeveloped count don't include failed cards", async () => {
    expect(collectionCards([waiting, failed]).undevelopedCount).toBe(1);

    const store: QueueStore = { save: async () => {}, list: async () => [waiting, failed] };
    const client = { baseUrl: "http://127.0.0.1:3000" } as ApiClient;
    expect(await createQueue({ store, client, snapshotFile: () => new Blob() }).size()).toBe(1);
  });
});

describe("undeveloped cards in the journal (#60)", () => {
  it("each undeveloped card shows as a saved print with Develop now; a failed one shows without it, and a revealed one isn't listed", () => {
    const developed: Card = {
      ...snapshot("c4d5e6f7-0a1b-4c2d-9e3f-4a5b6c7d8e9f", "potted-plant"),
      state: "developed",
      result: { status: "miss" },
      poppedOut: true,
    };

    const { saved } = collectionCards([waiting, developed, failed]);

    expect(saved).toEqual([
      expect.objectContaining({ clientId: waiting.clientId, snapshotUri: waiting.snapshotUri, title: "Undeveloped", developNow: true }),
      expect.objectContaining({ clientId: failed.clientId, snapshotUri: failed.snapshotUri, title: "Couldn't develop", developNow: false }),
    ]);
    expect(saved[0].line, "an Off the Grid snapshot carries its bonus").toContain("+1 tier");
  });
});
