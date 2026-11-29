import { cellToCenterChild, cellToParent } from "h3-js";
import { useEffect, useState } from "react";
import type { ApiClient } from "../api/client";
import { fetchShop } from "../api/shop";
import { DISTRICT_RESOLUTION } from "../map/districts";
import { HEX_RESOLUTION } from "../map/reveal";

/** Whether each district has a shop, as the server answered. A failed ask isn't kept, so the next visit asks again. */
const known = new Map<string, boolean>();

/**
 * Whether the district the player's res-9 `cell` is in has a shop. Asks `GET /api/shop` once per district, with the
 * district's centre cell rather than the player's, so the ask reveals only the district (P1). False until it answers,
 * and when it can't (logged by `fetchShop`).
 */
export function useShopHere(client: ApiClient, cell: string): boolean {
  const district = cellToParent(cell, DISTRICT_RESOLUTION);
  const [answers, setAnswers] = useState<ReadonlyMap<string, boolean>>(() => new Map(known));

  useEffect(() => {
    if (known.has(district)) return;
    let active = true;
    void fetchShop(client, cellToCenterChild(district, HEX_RESOLUTION)).then((answer) => {
      if (answer.kind !== "shop" && answer.kind !== "none") return;
      known.set(district, answer.kind === "shop");
      if (active) setAnswers(new Map(known));
    });
    return () => {
      active = false;
    };
  }, [client, district]);

  return answers.get(district) ?? false;
}
