import type { Cosmetic, CosmeticSlot } from "../../../contracts/cosmetic";
import type { District } from "../../../contracts/district";
import type { PurchaseResult } from "../../../contracts/purchase";
import type { ProfileFetch } from "../api/me";
import type { ApiError } from "../api/request";
import type { EquipFetch, Equipped, PurchaseFetch, ShopAnswer, ShopFetch } from "../api/shop";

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

/** The shop as the screen shows it: its district, the player's Waypoints balance, what they own and wear, and each cosmetic. */
export type ShopView = {
  district: District;
  waypoints: number;
  owned: readonly string[];
  equipped: Equipped;
  items: ShopItem[];
};

/** A purchase or a wear being sent. Kept, so "Try again" sends the same one (a purchase is idempotent on its clientId). */
export type ShopRequest =
  | { kind: "buy"; cosmeticId: string; clientId: string }
  | { kind: "wear"; cosmeticId: string; slot: CosmeticSlot };

/** What a purchase or a wear came to, in words; a send that failed can be tried again. */
type ShopNotice = { text: string; retry?: ShopRequest };

/** What the shop screen shows. */
export type ShopState =
  | { status: "loading" }
  | { status: "closed"; message: string }
  | { status: "error"; message: string }
  | { status: "ready"; shop: ShopView; sending: ShopRequest | null; notice: ShopNotice | null };

type Ready = Extract<ShopState, { status: "ready" }>;

type ShopAction =
  | { type: "loaded"; shop: ShopFetch; profile: ProfileFetch }
  | { type: "retry" }
  | { type: "send"; request: ShopRequest }
  | { type: "bought"; result: PurchaseFetch }
  | { type: "worn"; result: EquipFetch }
  | { type: "dismiss" };

/** The screen opens loading. */
export const initialShop: ShopState = { status: "loading" };

const SLOT_NAMES: Record<CosmeticSlot, string> = { hat: "Hat", outfit: "Outfit", accessory: "Accessory" };

const CLOSED_MESSAGE = "There's no shop in this district. Each district's shop opens while you're in it.";

const ERROR_MESSAGES: Record<ApiError["kind"], string> = {
  unauthorized: "The shop didn't accept this phone.",
  server: "The shop had a problem.",
  timeout: "The shop took too long to answer.",
  network: "Couldn't reach the shop.",
  invalid: "The shop's answer couldn't be read.",
};

type ShopContents = Omit<ShopView, "items"> & { cosmetics: readonly Cosmetic[] };

/** The shop's cosmetics, each marked by whether the player owns it or wears it in its slot. */
function viewOf({ cosmetics, ...shop }: ShopContents): ShopView {
  const owned = new Set(shop.owned);
  const items = cosmetics.map((cosmetic): ShopItem => {
    const wearing = shop.equipped[cosmetic.slot] === cosmetic.id;
    const has = wearing || owned.has(cosmetic.id);
    return {
      cosmetic,
      slotName: SLOT_NAMES[cosmetic.slot],
      priceLabel: `${cosmetic.price} Waypoints`,
      mark: wearing ? "Wearing" : has ? "Owned" : null,
      action: wearing ? null : has ? "wear" : "buy",
    };
  });
  return { ...shop, items };
}

function opened(answer: ShopAnswer, waypoints: number, equipped: Equipped): ShopView {
  const cosmetics = answer.cosmetics.map(({ owned: _owned, ...cosmetic }) => cosmetic);
  const owned = answer.cosmetics.filter((cosmetic) => cosmetic.owned).map((cosmetic) => cosmetic.id);
  return viewOf({ district: answer.district, waypoints, owned, equipped, cosmetics });
}

/** The shop again, with a new balance, the cosmetics owned now or what is worn now. */
function updated({ items, ...shop }: ShopView, change: Partial<Pick<ShopView, "waypoints" | "owned" | "equipped">>): ShopView {
  return viewOf({ ...shop, ...change, cosmetics: items.map((item) => item.cosmetic) });
}

function purchaseText(status: PurchaseResult["status"], name: string, shop: ShopView): string {
  switch (status) {
    case "bought":
      return `You bought the ${name}. ${shop.waypoints} Waypoints left.`;
    case "owned":
      return `You already own the ${name}.`;
    case "too-poor":
      return `Too few Waypoints for the ${name} yet. Meet more Locals to earn them.`;
    case "wrong-district":
      return `This shop is in another district. Walk back into ${shop.district.name} to buy here.`;
  }
}

function nameOf(shop: ShopView, cosmeticId: string): string {
  return shop.items.find((item) => item.cosmetic.id === cosmeticId)?.cosmetic.name ?? "cosmetic";
}

/** The send is over: what it came to, over the shop as it stands now. */
function settle(state: Ready, notice: ShopNotice, shop = state.shop): ShopState {
  return { status: "ready", shop, sending: null, notice };
}

export function shopReducer(state: ShopState, action: ShopAction): ShopState {
  switch (action.type) {
    case "retry":
      return { status: "loading" };
    case "loaded": {
      const { shop, profile } = action;
      if (shop.kind === "none") return { status: "closed", message: CLOSED_MESSAGE };
      if (shop.kind !== "shop") return { status: "error", message: ERROR_MESSAGES[shop.kind] };
      if (profile.kind !== "profile") return { status: "error", message: ERROR_MESSAGES[profile.kind] };
      const view = opened(shop.shop, profile.profile.waypoints ?? 0, profile.profile.equipped ?? {});
      return { status: "ready", shop: view, sending: null, notice: null };
    }
    case "send":
      if (state.status !== "ready" || state.sending) return state;
      return { ...state, sending: action.request, notice: null };
    case "dismiss":
      return state.status === "ready" && state.notice ? { ...state, notice: null } : state;
    case "bought": {
      if (state.status !== "ready" || state.sending?.kind !== "buy") return state;
      const { result } = action;
      const name = nameOf(state.shop, state.sending.cosmeticId);
      if (result.kind === "unknown") return settle(state, { text: `This shop doesn't sell the ${name} any more.` });
      if (result.kind !== "result") return settle(state, { text: ERROR_MESSAGES[result.kind], retry: state.sending });
      const shop = updated(state.shop, { waypoints: result.result.waypoints, owned: result.result.cosmetics });
      return settle(state, { text: purchaseText(result.result.status, name, shop) }, shop);
    }
    case "worn": {
      if (state.status !== "ready" || state.sending?.kind !== "wear") return state;
      const { result } = action;
      const name = nameOf(state.shop, state.sending.cosmeticId);
      if (result.kind === "not-owned") return settle(state, { text: `You don't own the ${name} yet.` });
      if (result.kind !== "equipped") return settle(state, { text: ERROR_MESSAGES[result.kind], retry: state.sending });
      return settle(state, { text: `You're wearing the ${name}.` }, updated(state.shop, { equipped: result.equipped }));
    }
    default:
      return state;
  }
}
