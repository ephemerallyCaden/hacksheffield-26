import type { Cosmetic, CosmeticSlot } from "../../../contracts/cosmetic";
import type { District } from "../../../contracts/district";
import type { ProfileFetch } from "../api/me";
import type { EquipFetch, Equipped, PurchaseFetch, ShopFetch } from "../api/shop";

/** A cosmetic as the shop lists it. */
export type ShopItem = {
  cosmetic: Cosmetic;
  /** "Hat", "Outfit" or "Accessory". */
  slotName: string;
  /** "15 Waypoints". */
  priceLabel: string;
  /** An owned cosmetic is marked; the one worn in its slot says so. */
  mark: "Owned" | "Wearing" | null;
  /** Buy one for sale, wear one owned; the one worn has no action. */
  action: "buy" | "wear" | null;
};

/** The shop as the screen shows it: its district, the player's Waypoints balance, what they wear and each cosmetic. */
export type ShopView = {
  district: District;
  waypoints: number;
  equipped: Equipped;
  items: ShopItem[];
};

/** A purchase or a wear being sent. Kept, so "Try again" sends the same one (a purchase is idempotent on its clientId). */
export type ShopRequest =
  | { kind: "buy"; cosmeticId: string; clientId: string }
  | { kind: "wear"; cosmeticId: string; slot: CosmeticSlot };

/** What a purchase or a wear came to, in words; a send that failed can be tried again. */
export type ShopNotice = { text: string; retry?: ShopRequest };

/** What the shop screen shows. */
export type ShopState =
  | { status: "loading" }
  | { status: "closed"; message: string }
  | { status: "error"; message: string }
  | { status: "ready"; shop: ShopView; sending: ShopRequest | null; notice: ShopNotice | null };

export type ShopAction =
  | { type: "loaded"; shop: ShopFetch; profile: ProfileFetch }
  | { type: "retry" }
  | { type: "send"; request: ShopRequest }
  | { type: "bought"; result: PurchaseFetch }
  | { type: "worn"; result: EquipFetch }
  | { type: "dismiss" };

/** The screen opens loading. */
export const initialShop: ShopState = { status: "loading" };

export function shopReducer(_state: ShopState, _action: ShopAction): ShopState {
  throw new Error("not implemented");
}
