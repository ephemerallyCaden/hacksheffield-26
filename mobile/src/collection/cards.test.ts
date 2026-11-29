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
    const { cards } = collectionCards([waiting, failed]);

    expect(cards.find((card) => card.clientId === failed.clientId)).toMatchObject({ state: "failed", error: true });
    expect(cards.find((card) => card.clientId === waiting.clientId)).toMatchObject({ error: false });
  });

  it("size() and the undeveloped count don't include failed cards", async () => {
    expect(collectionCards([waiting, failed]).undevelopedCount).toBe(1);

    const store: QueueStore = { save: async () => {}, list: async () => [waiting, failed] };
    const client = { baseUrl: "http://127.0.0.1:3000" } as ApiClient;
    expect(await createQueue({ store, client, snapshotFile: () => new Blob() }).size()).toBe(1);
  });
});
