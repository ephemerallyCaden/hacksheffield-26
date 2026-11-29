import React, { useEffect, useReducer, useState, type ReactNode } from "react";
import Storage from "expo-sqlite/kv-store";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { feel } from "../feel/device";
import type { ApiClient } from "../api/client";
import { fetchProfile } from "../api/me";
import { collectionCards, developNow, type DevelopNowNotice, type SavedPrint } from "../collection/cards";
import { catalogue, collectionReducer, initialCollection } from "../collection/collection";
import type { BadgeCard } from "../journal/badges";
import type { Journal, JournalEntry } from "../journal/journal";
import { offlineQueue, reconnect, savedCards } from "../queue/current";
import type { Card } from "../queue/queue";
import type { Navigate } from "../route";
import { AppBar } from "../ui/AppBar";
import { Rule } from "../ui/Ink";
import { useInsets } from "../ui/insets";
import { Loading } from "../ui/Loading";
import { Paper } from "../ui/Paper";
import { Latent, Print } from "../ui/Print";
import { Sheet } from "../ui/Sheet";
import { Snackbar } from "../ui/Snackbar";
import { localSprite } from "../ui/sprites";
import { EmptyJournal, NOTICE_MS } from "../ui/states";
import { Figures, UiText } from "../ui/Text";
import { TextButton } from "../ui/TextButton";
import { Texture } from "../ui/Texture";
import { color, layout, size, space, tier as tiers } from "../ui/theme";
import { tierLook } from "../ui/tier";
import { WaypointsText } from "../ui/WaypointsText";

type Props = { navigate: Navigate };

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

/** A Local's well: every Local at one scale on one floor (DESIGN.md → Fixed registration). */
const WELL = size.localSmall;
/** A silhouette's baseline is ink at 55% (ui.css `.tile__art::after`); an unmet Local is ink at 10%. */
const BASELINE_OPACITY = 0.55;
const UNMET_OPACITY = 0.1;
/** The profile reloads this long after a saved print develops into a Local, once for prints that develop close together. */
const RELOAD_MS = 500;

const unsprited = [...new Set(catalogue.map((entry) => entry.sprite))].filter((sprite) => !localSprite(sprite));
if (unsprited.length > 0) console.log(`field journal: no card sprite for ${unsprited.join(", ")}; drawing a placeholder`);

/**
 * The field journal: snapshots saved off the grid (#60), then every Local in the catalogue, met or a silhouette, by
 * family, then every badge, earned or empty. The Locals and badges are from `GET /api/me`; the saved snapshots are on
 * the phone, so they show with no signal too.
 */
export function CollectionScreen({ navigate }: Props) {
  const [state, dispatch] = useReducer(collectionReducer, initialCollection);
  const [badge, setBadge] = useState<BadgeCard>();
  const [cards, setCards] = useState<Card[]>([]);
  const [notice, setNotice] = useState<DevelopNowNotice>();
  const backToMap = () => navigate({ type: "backToMap" });
  const { bottom } = useInsets();

  const onDevelopNow = (print: SavedPrint) =>
    void developNow(print, { queue: offlineQueue, reconnect }).then(setNotice, (error: unknown) =>
      console.warn(`journal: Develop now failed: ${String(error)}`),
    );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // The saved snapshots. One that develops into a Local while the journal is open puts it on the pages, so the profile
  // reloads; a reload that fails keeps the pages as they are.
  useEffect(() => {
    let locals: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () =>
      void fetchProfile(client).then((result) => {
        if (result.kind === "profile") dispatch({ type: "settled", result });
      });
    const stop = savedCards.watch((list) => {
      const now = list.filter((card) => card.state === "developed" && card.result.local).length;
      if (locals !== undefined && now > locals) {
        clearTimeout(timer);
        timer = setTimeout(reload, RELOAD_MS);
      }
      locals = now;
      setCards(list);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);

  useEffect(() => {
    if (state.status !== "loading") return;
    let active = true;
    void fetchProfile(client).then((result) => {
      if (active) dispatch({ type: "settled", result });
    });
    return () => {
      active = false;
    };
  }, [state.status]);

  const opened = state.status === "ready" || state.status === "empty" ? state : undefined;
  const { saved, undevelopedCount } = collectionCards(cards);
  const journal = opened?.journal;
  const met = journal?.families.reduce((sum, family) => sum + family.met, 0) ?? 0;
  const total = journal?.families.reduce((sum, family) => sum + family.total, 0) ?? 0;

  return (
    <Paper ground="gridQuiet" style={styles.screen}>
      <AppBar
        title="Field journal"
        onBack={backToMap}
        backLabel="Back to the map"
        end={journal && <Figures variant="label" accessibilityLabel={`${met} of ${total} met`}>{`${met} / ${total} met`}</Figures>}
      />

      {state.status === "loading" && <Loading label="Opening your journal…" />}

      {(opened || saved.length > 0) && (
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom + space.xxl }]}>
          {saved.length > 0 && <SavedPrints prints={saved} waiting={undevelopedCount} onDevelopNow={onDevelopNow} />}
          {opened && <JournalPages journal={opened.journal} badges={opened.badges} onBadge={setBadge} />}
        </ScrollView>
      )}

      {badge ? (
        <BadgeSheet key={badge.id} badge={badge} onClose={() => setBadge(undefined)} />
      ) : (
        state.status === "empty" && saved.length === 0 && <EmptyJournal onNotNow={backToMap} onExplore={backToMap} />
      )}

      {state.status === "error" && (
        <View style={styles.error}>
          <Snackbar title={state.message} action={{ label: "Try again", onPress: () => dispatch({ type: "retry" }) }} />
        </View>
      )}

      {notice && (
        <View style={[styles.notice, { bottom: bottom + space.lg }]}>
          <Snackbar title={notice.title} detail={notice.detail} />
        </View>
      )}
    </Paper>
  );
}

type PagesProps = { journal: Journal; badges: BadgeCard[]; onBadge: (badge: BadgeCard) => void };

/** Memoised, so opening or closing a badge's sheet doesn't redraw every page. */
const JournalPages = React.memo(function JournalPages({ journal, badges, onBadge }: PagesProps) {
  return (
    <>
      {journal.waypoints !== undefined && (
        <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={`${journal.waypoints} Waypoints`}>
          <UiText variant="bodyStrong">Waypoints</UiText>
          <WaypointsText variant="figure" style={styles.balance}>
            {`${journal.waypoints} Waypoints`}
          </WaypointsText>
        </View>
      )}
      {journal.families.map((family) => (
        <React.Fragment key={family.family}>
          <SectionHead title={family.name} measure={`${family.met} / ${family.total}`} label={`${family.met} of ${family.total} met`} />
          {family.entries.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </React.Fragment>
      ))}
      <Badges badges={badges} onBadge={onBadge} />
      {journal.cosmetics && <Rows title="Cosmetics" rows={journal.cosmetics.map((id) => ({ key: id, name: id }))} />}
    </>
  );
});

function SectionHead({ title, measure, label }: { title: string; measure: string; label?: string }) {
  return (
    <View style={styles.sectionHead} accessible accessibilityRole="header" accessibilityLabel={label ? `${title}, ${label}` : title}>
      <UiText variant="title">{title}</UiText>
      <UiText variant="figure" style={styles.measure}>
        {measure}
      </UiText>
    </View>
  );
}

/**
 * A met Local as a print on its tier's sky, outlined in its tier's border, with how often it was met, its tier, lore, its
 * line about the place and where it was met.
 */
function Entry({ entry }: { entry: JournalEntry }) {
  if (entry.status === "unmet") return <Silhouette sprite={entry.sprite} />;
  const { name: tierName, sky } = tiers[entry.tier];
  const label = `${entry.name}${entry.count ? `, met ${entry.count}` : ""}, ${tierName}. ${entry.lore} Met ${entry.stamp}`;
  return (
    <View style={styles.entry} accessible accessibilityRole="text" accessibilityLabel={label}>
      <View style={styles.printAt}>
        <Print size={WELL} sky={sky} outline={tierLook(entry.tier).border}>
          <Portrait sprite={entry.sprite} />
        </Print>
      </View>
      <View style={styles.entryText}>
        <View style={styles.entryHead}>
          <UiText variant="title">{entry.name}</UiText>
          {entry.count && (
            <UiText variant="figure" style={styles.measure}>
              {entry.count}
            </UiText>
          )}
        </View>
        <UiText variant="label">{tierName}</UiText>
        <UiText variant="body">{entry.lore}</UiText>
        {entry.placeLore && <UiText variant="body">“{entry.placeLore}”</UiText>}
        <Figures variant="caption">{entry.stamp}</Figures>
      </View>
    </View>
  );
}

/** A Local still to find: its shape in ink at 10% on a hairline baseline, and "???". */
function Silhouette({ sprite }: { sprite: string }) {
  return (
    <View style={styles.entry} accessible accessibilityRole="text" accessibilityLabel="A Local not yet met">
      <View style={styles.silhouette}>
        <Rule color={color.ink} opacity={BASELINE_OPACITY} inset={space.md} width={WELL} seed={sprite} />
        <Portrait sprite={sprite} unmet />
      </View>
      <View style={styles.entryText}>
        <UiText variant="title">???</UiText>
      </View>
    </View>
  );
}

/** The card sprite, or a round placeholder until the art pipeline ships one. */
function Portrait({ sprite, unmet = false }: { sprite: string; unmet?: boolean }) {
  const source = localSprite(sprite);
  const tint = unmet ? { tintColor: color.ink, opacity: UNMET_OPACITY } : undefined;
  if (!source) return <View style={[styles.local, styles.placeholder, unmet && { opacity: UNMET_OPACITY }]} />;
  return <Image source={source} style={[styles.local, tint]} resizeMode="contain" />;
}

/**
 * Snapshots saved off the grid (#60): each a latent print with what it waits for, and Develop now. A failed one shows
 * why in the kit's error snackbar instead (#255).
 */
function SavedPrints({ prints, waiting, onDevelopNow }: { prints: SavedPrint[]; waiting: number; onDevelopNow: (print: SavedPrint) => void }) {
  return (
    <>
      <SectionHead title="Saved off the grid" measure={`${waiting} to develop`} label={`${waiting} to develop`} />
      {prints.map((print) => (
        <View key={print.clientId} style={styles.entry}>
          <View style={styles.printAt}>
            <Print size={WELL}>
              <Latent>
                <Image source={{ uri: print.snapshotUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              </Latent>
            </Print>
          </View>
          <View style={styles.entryText}>
            {print.error ? (
              <Snackbar title={print.title} detail={print.line} />
            ) : (
              <>
                <UiText variant="title">{print.title}</UiText>
                <UiText variant="body">{print.line}</UiText>
              </>
            )}
            {print.developNow && (
              <View style={styles.developNow}>
                <TextButton
                  label="Develop now"
                  onPress={() => onDevelopNow(print)}
                  accessibilityHint={print.ready ? "Develops this print" : "Uploads your saved snapshots now"}
                />
              </View>
            )}
          </View>
        </View>
      ))}
    </>
  );
}

/** Cosmetics as hand-ruled rows. */
function Rows({ title, rows }: { title: string; rows: { key: string; name: string }[] }) {
  return (
    <>
      <SectionHead title={title} measure={`${rows.length}`} />
      {rows.length === 0 && <UiText variant="caption">None yet.</UiText>}
      {rows.map((row, i) => (
        <Ruled key={row.key} last={i === rows.length - 1} seed={row.key}>
          <UiText variant="body">{row.name}</UiText>
        </Ruled>
      ))}
    </>
  );
}

/** Every badge as a hand-ruled row, earned or empty. A tap opens its sheet. */
function Badges({ badges, onBadge }: { badges: BadgeCard[]; onBadge: (badge: BadgeCard) => void }) {
  const earned = badges.filter((badge) => badge.status === "earned").length;
  return (
    <>
      <SectionHead title="Badges" measure={`${earned} / ${badges.length}`} label={`${earned} of ${badges.length} earned`} />
      {badges.map((badge, i) => {
        const held = badge.status === "earned";
        return (
          <Pressable
            key={badge.id}
            onPressIn={() => feel.press("key")}
            onPress={() => onBadge(badge)}
            accessibilityRole="button"
            accessibilityLabel={`${badge.name}, ${held ? "earned" : "not earned yet"}`}
            accessibilityHint={held ? "Shows when and where you earned it" : "Shows how to earn it"}
          >
            {({ pressed }) => (
              <Ruled last={i === badges.length - 1} seed={badge.id}>
                {pressed && <Texture name="hatch" />}
                <UiText variant={held ? "bodyStrong" : "body"}>{badge.name}</UiText>
                <UiText variant="label" style={styles.measure}>
                  {held ? "Earned" : "Not yet"}
                </UiText>
              </Ruled>
            )}
          </Pressable>
        );
      })}
    </>
  );
}

/** A tapped badge: how to earn it and the player's progress, or what earned it, when and where. */
function BadgeSheet({ badge, onClose }: { badge: BadgeCard; onClose: () => void }) {
  const [body, line] = badge.status === "empty" ? [badge.hint, badge.progress] : [badge.earned, badge.stamp];
  return (
    <Sheet title={badge.name} body={body} primary={{ label: "Got it", onPress: onClose }}>
      {line && (
        <Figures variant="label" style={styles.badgeLine}>
          {line}
        </Figures>
      )}
    </Sheet>
  );
}

function Ruled({ children, last, seed }: { children: ReactNode; last: boolean; seed: string }) {
  return (
    <View style={styles.row}>
      {children}
      {!last && <Rule color={color.line} seed={seed} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: layout.margin },
  sectionHead: { flexDirection: "row", alignItems: "baseline", gap: space.md, marginTop: space.xl, marginBottom: space.md },
  measure: { marginLeft: "auto" },
  balance: { marginLeft: "auto", alignSelf: "center" },
  entry: { flexDirection: "row", alignItems: "flex-start", gap: space.lg, marginBottom: space.xl },
  entryText: { flex: 1, gap: space.xs },
  entryHead: { flexDirection: "row", alignItems: "baseline", gap: space.md },
  printAt: { alignSelf: "flex-start" },
  silhouette: { width: WELL + 2 * space.md, height: WELL, alignItems: "center", justifyContent: "flex-end" },
  local: { width: WELL, height: WELL },
  placeholder: { borderRadius: WELL / 2, backgroundColor: color.paperDim },
  row: { flexDirection: "row", alignItems: "baseline", gap: space.md, minHeight: size.touchMin, paddingVertical: 13 },
  error: { paddingHorizontal: space.md, paddingTop: space.lg },
  notice: { position: "absolute", left: space.md, right: space.md },
  badgeLine: { marginTop: space.md },
  developNow: { alignSelf: "flex-start" },
});
