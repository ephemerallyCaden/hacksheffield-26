import type { CardStore } from "./store";

/**
 * Debug's Clear saved prints (#466): removes every queued card, so the "N prints ready to develop" sheet and the
 * journal's "Saved off the grid" section go, then deletes each card's saved snapshot with `deleteSnapshot`. Only the
 * cards' store key changes: the device id (and with it the seeded history) and the revealed hexes stay. If the cards
 * can't be saved cleared, the snapshots are kept, since the cards come back after a restart.
 */
export async function clearSavedPrints(cards: Pick<CardStore, "clear">, deleteSnapshot: (uri: string) => void): Promise<void> {
  const removed = await cards.clear().catch((error: unknown) => {
    console.warn(`queue: could not clear the saved prints, keeping their snapshots: ${String(error)}`);
    return null;
  });
  if (!removed) return;
  for (const { clientId, snapshotUri } of removed) {
    try {
      deleteSnapshot(snapshotUri);
    } catch (error) {
      console.warn(`queue: could not delete the snapshot for find ${clientId} (${snapshotUri}): ${String(error)}`);
    }
  }
  console.log(`queue: cleared ${removed.length} saved print(s) and their snapshots`);
}
