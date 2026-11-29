/** A small round key in the map's corner (#418): what it opens, its kit icon, its label and hint. */
export type MapKey = { id: "shop" | "leaderboard"; icon: "shop" | "trophy"; label: string; hint: string };

/** The map's corner keys: the Leaderboard always, and the district's Shop only where there is one (`useShopHere`). */
export function mapKeys(shopHere: boolean): MapKey[] {
  void shopHere;
  throw new Error("not implemented");
}
