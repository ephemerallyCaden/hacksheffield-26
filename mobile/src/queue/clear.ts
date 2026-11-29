import type { CardStore } from "./store";

/** Debug's Clear saved prints (#466). */
export async function clearSavedPrints(cards: Pick<CardStore, "clear">, deleteSnapshot: (uri: string) => void): Promise<void> {
  void cards;
  void deleteSnapshot;
  throw new Error("not implemented");
}
