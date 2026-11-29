import { cellToCenterChild, cellToParent } from "h3-js";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ApiClient } from "../api/client";
import { fetchShop } from "../api/shop";
import { DISTRICT_RESOLUTION } from "../map/districts";
import { HEX_RESOLUTION } from "../map/reveal";

/**
 * Whether each district has a shop, as the server answered, until the shop districts ship in the app (#232). A failed
 * ask isn't kept, so the next visit asks again.
 */
const known = new Map<string, boolean>();
/** The districts being asked about now, so a return before the answer doesn't ask twice. */
const asking = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Whether the district the player's res-9 `cell` is in has a shop. Asks `GET /api/shop` once per district, with the
 * district's centre cell rather than the player's, so the ask reveals only the district (P1). False until it answers,
 * and when it can't (logged by `fetchShop`).
 */
export function useShopHere(client: ApiClient, cell: string): boolean {
  const district = useMemo(() => cellToParent(cell, DISTRICT_RESOLUTION), [cell]);
  const open = useSyncExternalStore(subscribe, useCallback(() => known.get(district) ?? false, [district]));

  useEffect(() => {
    if (known.has(district) || asking.has(district)) return;
    asking.add(district);
    void fetchShop(client, cellToCenterChild(district, HEX_RESOLUTION)).then((answer) => {
      asking.delete(district);
      if (answer.kind !== "shop" && answer.kind !== "none") return;
      known.set(district, answer.kind === "shop");
      listeners.forEach((listener) => listener());
    });
  }, [client, district]);

  return open;
}
