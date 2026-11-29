import { randomUUID } from "expo-crypto";
import Storage from "expo-sqlite/kv-store";
import React, { useEffect, useReducer } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import type { CosmeticSlot } from "../../../contracts/cosmetic";
import type { ApiClient } from "../api/client";
import { fetchProfile } from "../api/me";
import { buyCosmetic, equipCosmetic, fetchShop } from "../api/shop";
import type { Navigate } from "../route";
import { initialShop, shopReducer, type ShopItem, type ShopRequest } from "../shop/shop";
import { AppBar } from "../ui/AppBar";
import { Rule } from "../ui/Ink";
import { useInsets } from "../ui/insets";
import { Loading } from "../ui/Loading";
import { Paper } from "../ui/Paper";
import { Snackbar } from "../ui/Snackbar";
import { Figures, UiText } from "../ui/Text";
import { TextButton } from "../ui/TextButton";
import { color, layout, size, space, tier } from "../ui/theme";

/** `h3` is the res-9 cell the shop was opened from: the only place sent with a purchase (P1). */
type Props = { navigate: Navigate; h3: string };

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

/** Each slot's placeholder swatch, until the cosmetics' sprites are drawn (#237). */
const SWATCH: Record<CosmeticSlot, string> = { hat: tier.uncommon.glow, outfit: tier.rare.glow, accessory: tier.legendary.glow };
const SWATCH_SIZE = 56;

console.log("shop: no cosmetic sprites yet (#237); drawing each cosmetic as its slot's placeholder swatch");

/** The shop of the district the player is in (#234): its cosmetics and prices, the Waypoints balance, Buy and Wear. */
export function ShopScreen({ navigate, h3 }: Props) {
  const [state, dispatch] = useReducer(shopReducer, initialShop);
  const backToMap = () => navigate({ type: "backToMap" });
  const { bottom } = useInsets();

  useEffect(() => {
    if (state.status !== "loading") return;
    let active = true;
    void Promise.all([fetchShop(client, h3), fetchProfile(client)]).then(([shop, profile]) => {
      if (active) dispatch({ type: "loaded", shop, profile });
    });
    return () => {
      active = false;
    };
  }, [state.status, h3]);

  const sending = state.status === "ready" ? state.sending : null;
  useEffect(() => {
    if (!sending) return;
    let active = true;
    if (sending.kind === "buy") {
      void buyCosmetic(client, { clientId: sending.clientId, cosmeticId: sending.cosmeticId, h3 }).then((result) => {
        if (active) dispatch({ type: "bought", result });
      });
    } else {
      void equipCosmetic(client, { slot: sending.slot, cosmeticId: sending.cosmeticId }).then((result) => {
        if (active) dispatch({ type: "worn", result });
      });
    }
    return () => {
      active = false;
    };
  }, [sending, h3]);

  function send(item: ShopItem) {
    const { id, slot } = item.cosmetic;
    const request: ShopRequest =
      item.action === "buy" ? { kind: "buy", cosmeticId: id, clientId: randomUUID() } : { kind: "wear", cosmeticId: id, slot };
    dispatch({ type: "send", request });
  }

  const shop = state.status === "ready" ? state.shop : undefined;
  const notice = state.status === "ready" ? state.notice : null;
  const retry = notice?.retry;

  return (
    <Paper ground="gridQuiet" style={styles.screen}>
      <AppBar
        title={shop?.district.name ?? "Shop"}
        onBack={backToMap}
        backLabel="Back to the map"
        end={shop && <Figures variant="label" accessibilityLabel={`${shop.waypoints} Waypoints`}>{`${shop.waypoints} Waypoints`}</Figures>}
      />

      {state.status === "loading" && <Loading label="Opening the shop…" />}

      {shop && (
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom + space.xxl + size.touchMin }]}>
          {shop.items.length === 0 && <UiText variant="body">Nothing for sale here yet.</UiText>}
          {shop.items.map((item, i) => (
            <Row
              key={item.cosmetic.id}
              item={item}
              busy={sending?.cosmeticId === item.cosmetic.id}
              disabled={sending !== null}
              last={i === shop.items.length - 1}
              onPress={() => send(item)}
            />
          ))}
        </ScrollView>
      )}

      {state.status === "closed" && (
        <View style={styles.closed}>
          <UiText variant="body" style={styles.closedText}>
            {state.message}
          </UiText>
          <TextButton label="Back to the map" onPress={backToMap} />
        </View>
      )}

      {state.status === "error" && (
        <View style={styles.error}>
          <Snackbar title={state.message} action={{ label: "Try again", onPress: () => dispatch({ type: "retry" }) }} />
        </View>
      )}

      {notice && (
        <View style={[styles.notice, { bottom: bottom + space.lg }]}>
          <Snackbar
            title={notice.text}
            action={
              retry
                ? { label: "Try again", onPress: () => dispatch({ type: "send", request: retry }) }
                : { label: "OK", onPress: () => dispatch({ type: "dismiss" }) }
            }
          />
        </View>
      )}
    </Paper>
  );
}

const ACTION_LABELS = {
  buy: { idle: "Buy", busy: "Buying…" },
  wear: { idle: "Wear", busy: "Putting it on…" },
} as const;

/** A cosmetic: its swatch, name, slot and price, whether it's owned or worn, and Buy or Wear. */
function Row({ item, busy, disabled, last, onPress }: { item: ShopItem; busy: boolean; disabled: boolean; last: boolean; onPress: () => void }) {
  const { cosmetic, slotName, priceLabel, mark, action } = item;
  const label = action && ACTION_LABELS[action][busy ? "busy" : "idle"];
  return (
    <View style={styles.item}>
      <View style={[styles.swatch, { backgroundColor: SWATCH[cosmetic.slot] }]} />
      <View
        style={styles.itemText}
        accessible
        accessibilityRole="text"
        accessibilityLabel={[cosmetic.name, slotName, priceLabel, mark].filter(Boolean).join(", ")}
      >
        <UiText variant="title">{cosmetic.name}</UiText>
        <Figures variant="caption">{`${slotName} · ${priceLabel}`}</Figures>
        {mark && <UiText variant="bodyStrong">{mark}</UiText>}
      </View>
      {label && <TextButton label={label} onPress={onPress} disabled={disabled} accessibilityLabel={`${label} the ${cosmetic.name}`} />}
      {!last && <Rule color={color.line} seed={cosmetic.id} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: layout.margin, paddingTop: space.lg },
  item: { flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.lg },
  swatch: { width: SWATCH_SIZE, height: SWATCH_SIZE, borderRadius: space.md },
  itemText: { flex: 1, gap: space.xs },
  closed: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.lg, padding: space.xl },
  closedText: { textAlign: "center" },
  error: { paddingHorizontal: space.md, paddingTop: space.lg },
  notice: { position: "absolute", left: space.md, right: space.md },
});
