import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Easing, Image, Pressable, StyleSheet, Text, View, type FilterFunction } from "react-native";
import type { EventSubscription } from "expo";
import { Accelerometer } from "expo-sensors";
import type { Tier } from "../../../contracts/tier";
import mapPalette from "../../../design/map/map-style.json";
import { feel } from "../feel/device";
import { answer, DEVELOP_START, isDeveloped, progress, READING_MS, sense, tap, type Develop } from "./shake";
import { glowBleed, tierHint, type TierHint } from "./tier-hint";

type Props = {
  /** The resized snapshot. */
  uri: string;
  caption: string;
  /** The find developed into a Local: once the print is shaken full, or has filled by itself, it runs up to colour and calls `onResolved`. */
  resolved: boolean;
  /** The Local's tier, from the server's answer (none in phase 1: common). The develop hints at it (#290). */
  tier?: Tier;
  onResolved: () => void;
};

const { ink } = mapPalette;
const paper = mapPalette.ramps.render.light;

/** motion.md §2: while waiting, `p` breathes between latent (0) and light silver (0.6) every 2.4 s. */
const BREATH_MS = 2_400;
const BREATH_TOP = 0.6;
/** Resolving runs `p` from wherever it is to colour (1). */
const RESOLVE_MS = 600;
/** The print follows its develop progress this smoothly, so a shake's step doesn't jump (chrome never moves in held steps). */
const FOLLOW_MS = 150;

type Look = { grayscale: number; contrast: number; brightness: number; opacity: number };
const LATENT: Look = { grayscale: 1, contrast: 0.35, brightness: 1.55, opacity: 0.35 };
const SILVER: Look = { grayscale: 1, contrast: 1.05, brightness: 1, opacity: 1 };
const COLOUR: Look = { grayscale: 0, contrast: 1, brightness: 1, opacity: 1 };

function mix(a: Look, b: Look, t: number): Look {
  const at = (k: keyof Look) => a[k] + (b[k] - a[k]) * t;
  return { grayscale: at("grayscale"), contrast: at("contrast"), brightness: at("brightness"), opacity: at("opacity") };
}

/** The develop ramp (motion.md §0): latent → silver over the first 60%, silver → colour over the rest. */
function look(p: number): FilterFunction[] {
  const l = p <= BREATH_TOP ? mix(LATENT, SILVER, p / BREATH_TOP) : mix(SILVER, COLOUR, (p - BREATH_TOP) / (1 - BREATH_TOP));
  return [{ grayscale: l.grayscale }, { contrast: l.contrast }, { brightness: l.brightness }, { opacity: l.opacity }];
}

const easeInOut = Easing.inOut(Easing.quad);

/**
 * The develop (motion.md §2): the grabbed AR view on a paper print, coming up out of the paper while the find develops.
 * Each shake of the phone (#289) brings it further up with a haptic tick; the breathing rides on top of that progress.
 * Once the server has answered, the print hints at the tier (#290): its glow bleeds into the silver, the resolve pulses
 * once per tier step, and a legendary holds a little longer before it resolves.
 */
export function DevelopPrint({ uri, caption, resolved, tier, onResolved }: Props) {
  const [p, setP] = useState(0);
  const [bleed, setBleed] = useState(0);
  const [done, setDone] = useState(false);
  const current = useRef(0);
  const develop = useRef<Develop>(DEVELOP_START);
  const sensor = useRef<EventSubscription | undefined>(undefined);
  /** When the print started its run up to colour, and from where. */
  const finish = useRef<{ at: number; from: number } | null>(null);
  /** The find's tier hint, set once the server has answered. */
  const hint = useRef<TierHint>(tierHint());

  const advance = useCallback((next: Develop, now: number) => {
    if (next === develop.current || finish.current) return;
    develop.current = next;
    feel.tick(progress(next, now));
    if (next.shaken >= 1) {
      sensor.current?.remove();
      sensor.current = undefined;
    }
  }, []);

  useEffect(() => {
    if (!resolved) return;
    hint.current = tierHint(tier);
    develop.current = answer(develop.current, Date.now(), hint.current.holdMs);
  }, [resolved, tier]);

  useEffect(() => {
    let mounted = true;
    const selfDevelop = (why: string) => console.log(`AR-FIND develop: ${why}; tap or wait for automatic development`);
    Accelerometer.isAvailableAsync()
      .then((available) => {
        if (!mounted || finish.current || develop.current.shaken >= 1) return;
        if (!available) {
          selfDevelop("no accelerometer");
          return;
        }
        Accelerometer.setUpdateInterval(READING_MS);
        sensor.current = Accelerometer.addListener((reading) => {
          const now = Date.now();
          advance(sense(develop.current, reading, now), now);
        });
      })
      .catch((error: unknown) => {
        if (mounted) selfDevelop(`the accelerometer failed (${String(error)})`);
      });
    return () => {
      mounted = false;
      sensor.current?.remove();
      sensor.current = undefined;
    };
  }, [advance]);

  useEffect(() => {
    const start = Date.now();
    let last = start;
    let shown = progress(develop.current, start);
    let frame = requestAnimationFrame(function tick() {
      const now = Date.now();
      const d = develop.current;
      const sinceAnswer = d.answeredAt === undefined ? undefined : now - d.answeredAt;
      if (!finish.current && isDeveloped(d, now)) {
        finish.current = { at: now, from: current.current };
        feel.resolve(hint.current.pulses);
        setDone(true);
        console.log(
          `AR-FIND develop done ${sinceAnswer} ms after the answer, ${Math.round(d.shaken * 100)}% by shaking or tapping, ${hint.current.pulses} pulse(s)`,
        );
      }
      /** How far the run up to colour has gone, eased: 0 until the print finishes. */
      let reveal = 0;
      if (finish.current) {
        const { at, from } = finish.current;
        reveal = easeInOut(Math.min(1, (now - at) / RESOLVE_MS));
        current.current = from + (1 - from) * reveal;
      } else {
        shown += (progress(d, now) - shown) * Math.min(1, (now - last) / FOLLOW_MS);
        const phase = ((now - start) % (2 * BREATH_MS)) / BREATH_MS;
        current.current = shown + (1 - shown) * BREATH_TOP * easeInOut(phase <= 1 ? phase : 2 - phase);
      }
      setP(current.current);
      setBleed(glowBleed(current.current, sinceAnswer, reveal));
      if (reveal === 1) {
        onResolved();
        return;
      }
      last = now;
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [onResolved]);

  return (
    <View style={styles.scrim} pointerEvents="box-none">
      <Pressable
        style={styles.print}
        accessibilityRole="button"
        accessibilityLabel="Develop the print"
        disabled={done}
        onPress={() => {
          const now = Date.now();
          advance(tap(develop.current, now), now);
        }}
      >
        <View>
          <View style={[styles.well, { filter: look(p) }]}>
            <Image source={{ uri }} style={styles.image} resizeMode="cover" />
          </View>
          {bleed > 0 && <View style={[styles.glow, { backgroundColor: tierHint(tier).glow, opacity: bleed }]} />}
        </View>
      </Pressable>
      <View style={styles.caption} pointerEvents="none">
        {!resolved && <ActivityIndicator color={paper} />}
        <Text style={styles.captionText} accessibilityLiveRegion="polite">
          {caption}
        </Text>
      </View>
      {!done && <Text style={styles.hint}>Shake or tap to develop</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", backgroundColor: `${ink}8c` },
  print: { padding: 12, backgroundColor: paper, borderWidth: 1.5, borderColor: ink },
  well: { width: 220, height: 293, backgroundColor: paper, overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  /** Over the well but outside its filter, which would grey it too: `color` keeps the print's lights and darks in the glow's hue. */
  glow: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, mixBlendMode: "color" },
  caption: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  captionText: { fontSize: 18, color: paper },
  hint: { marginTop: 8, fontSize: 16, color: paper },
});
