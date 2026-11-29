import { randomUUID } from "expo-crypto";
import Storage from "expo-sqlite/kv-store";
import React, { useEffect, useReducer } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import type { Cosmetic, CosmeticSlot } from "../../../contracts/cosmetic";
import { cosmeticIcons } from "../../assets/icons/cosmetics";
import type { ApiClient } from "../api/client";
import { fetchProfile } from "../api/me";
import { saveEquipped } from "../api/profile-cache";
import { buyCosmetic, equipCosmetic, fetchShop } from "../api/shop";
import { wear } from "../character/worn";
import type { Navigate } from "../route";
import { initialShop, shopReducer, type ShopItem, type ShopRequest } from "../shop/shop";
import { AppBar } from "../ui/AppBar";
import { Rule } from "../ui/Ink";
import { useInsets } from "../ui/insets";
import { Loading } from "../ui/Loading";
import { Paper } from "../ui/Paper";
import { Sheet } from "../ui/Sheet";
import { Snackbar } from "../ui/Snackbar";
import { UiText } from "../ui/Text";
import { Pill } from "../ui/Pill";
import { color, layout, line, size, space, tier } from "../ui/theme";
import { WaypointsText } from "../ui/WaypointsText";

/** `h3` is the res-9 cell the shop was opened from: the only place sent with a purchase (P1). */
type Props = { navigate: Navigate; h3: string };

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

/** Each slot's placeholder swatch, for a cosmetic with no item icon. */
const SWATCH: Record<CosmeticSlot, string> = { hat: tier.uncommon.glow, outfit: tier.rare.glow, accessory: tier.legendary.glow };
const ART_SIZE = 56;

/** Item icons already logged as missing, so each is logged once. */
const unshown = new Set<string>();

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

  const ready = state.status === "ready" ? state : null;
  const sending = ready?.sending ?? null;
  useEffect(() => {
    if (!sending) return;
    let active = true;
    if (sending.kind === "buy") {
      void buyCosmetic(client, { clientId: sending.clientId, cosmeticId: sending.cosmeticId, h3 }).then((result) => {
        if (active) dispatch({ type: "bought", result });
      });
    } else {
      void equipCosmetic(client, { slot: sending.slot, cosmeticId: sending.cosmeticId }).then((result) => {
        if (result.kind === "equipped") {
          wear(result.equipped);
          void saveEquipped(client.store, result.equipped);
        }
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

  const shop = ready?.shop;
  const notice = ready?.notice;
  const retry = notice?.retry;

  return (
    <Paper ground="gridQuiet" style={styles.screen}>
      <AppBar
        title={shop?.district.name ?? "Shop"}
        onBack={backToMap}
        backLabel="Back to the map"
        end={shop && <WaypointsText variant="label" accessible>{`${shop.waypoints} Waypoints`}</WaypointsText>}
      />

      {state.status === "loading" && <Loading label="Opening the shop…" />}

      {shop && (
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom + space.xxl + size.touchMin }]}>
          {shop.items.length === 0 && <UiText variant="body">Nothing for sale here yet.</UiText>}
          {shop.items.map((item, i) => (
            <Row
              key={item.cosmetic.id}
              item={item}
              balance={shop.waypoints}
              busy={sending?.cosmeticId === item.cosmetic.id}
              disabled={sending !== null}
              last={i === shop.items.length - 1}
              onPress={() => send(item)}
            />
          ))}
        </ScrollView>
      )}

      {state.status === "closed" && <Sheet title="No shop here" body={state.message} primary={{ label: "Back to the map", onPress: backToMap }} />}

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

type RowProps = { item: ShopItem; balance: number; busy: boolean; disabled: boolean; last: boolean; onPress: () => void };

/**
 * A cosmetic: its icon, name and slot, whether it's owned or worn, and Wear, or Buy with its price inside ("Buy ✦ 15"),
 * which waits, disabled, until the player's `balance` covers it.
 */
function Row({ item, balance, busy, disabled, last, onPress }: RowProps) {
  const { cosmetic, slotName, priceLabel, mark, action } = item;
  const label = action && ACTION_LABELS[action][busy ? "busy" : "idle"];
  const price = action === "buy" && !busy ? priceLabel : undefined;
  const short = action === "buy" && cosmetic.price > balance;
  return (
    <View style={styles.item}>
      <CosmeticArt cosmetic={cosmetic} />
      <View style={styles.itemText} accessible accessibilityRole="text" accessibilityLabel={[cosmetic.name, slotName, mark].filter(Boolean).join(", ")}>
        <UiText variant="title">{cosmetic.name}</UiText>
        <UiText variant="caption">{slotName}</UiText>
        {mark && <UiText variant="bodyStrong">{mark}</UiText>}
      </View>
      {label && (
        <Pill
          variant="secondary"
          label={label}
          price={price}
          onPress={onPress}
          disabled={disabled || short}
          accessibilityLabel={`${label} the ${cosmetic.name}${price ? ` for ${price}` : ""}`}
          accessibilityHint={short ? "Too few Waypoints for it yet" : undefined}
          style={styles.cta}
        />
      )}
      {!last && <Rule color={color.line} seed={cosmetic.id} />}
    </View>
  );
}

/** The cosmetic's item icon (#440), the cosmetic by itself framed for the row; its slot's swatch when it has none. */
function CosmeticArt({ cosmetic }: { cosmetic: Cosmetic }) {
  const icon = cosmeticIcons[cosmetic.sprite];
  if (!icon) {
    if (!unshown.has(cosmetic.sprite)) console.log(`shop: no item icon for ${cosmetic.sprite}; drawing its slot's placeholder swatch`);
    unshown.add(cosmetic.sprite);
    return <View style={[styles.art, styles.swatch, { backgroundColor: SWATCH[cosmetic.slot] }]} />;
  }
  return <Image source={icon} style={styles.art} accessible={false} importantForAccessibility="no" />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: layout.margin, paddingTop: space.lg },
  item: { flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.lg },
  art: { width: ART_SIZE, height: ART_SIZE },
  swatch: { borderRadius: space.md, borderWidth: line.bold, borderColor: color.ink },
  cta: { minWidth: 0, paddingHorizontal: space.lg },
  itemText: { flex: 1, gap: space.xs },
  error: { paddingHorizontal: space.md, paddingTop: space.lg },
  notice: { position: "absolute", left: space.md, right: space.md },
});
