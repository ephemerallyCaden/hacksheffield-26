/** A small round key in the map's corner (#418): what it opens, its kit icon, its label and hint. */
export type MapKey = { id: "shop" | "leaderboard"; icon: "shop" | "trophy"; label: string; hint: string };

const SHOP: MapKey = { id: "shop", icon: "shop", label: "Shop", hint: "Opens this district's shop" };
const LEADERBOARD: MapKey = { id: "leaderboard", icon: "trophy", label: "Leaderboard", hint: "Opens Sheffield's explorers, by XP" };

/** The map's corner keys: the district's Shop only where there is one (`useShopHere`), then the Leaderboard always. */
export function mapKeys(shopHere: boolean): MapKey[] {
  return shopHere ? [SHOP, LEADERBOARD] : [LEADERBOARD];
}
