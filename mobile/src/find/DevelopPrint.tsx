import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View, type FilterFunction } from "react-native";

type Props = {
  /** The resized snapshot. */
  uri: string;
  caption: string;
  /** The find developed into a Local: the print runs up to colour, then calls `onResolved`. */
  resolved: boolean;
  onResolved: () => void;
};

const INK = "#2B2140";
const PAPER = "#FBF7EE";

/** motion.md §2: while waiting, `p` breathes between latent (0) and light silver (0.6) every 2.4 s. */
const BREATH_MS = 2_400;
const BREATH_TOP = 0.6;
/** Resolving runs `p` from wherever it is to colour (1). */
const RESOLVE_MS = 600;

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

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** The develop (motion.md §2): the grabbed AR view on a paper print, coming up out of the paper while the find develops. */
export function DevelopPrint({ uri, caption, resolved, onResolved }: Props) {
  const [p, setP] = useState(0);
  const current = useRef(0);
  const done = useRef(onResolved);
  done.current = onResolved;

  useEffect(() => {
    const start = Date.now();
    const from = current.current;
    let frame = requestAnimationFrame(function tick() {
      const t = Date.now() - start;
      if (resolved) {
        const k = Math.min(1, t / RESOLVE_MS);
        current.current = from + (1 - from) * easeInOut(k);
        setP(current.current);
        if (k === 1) {
          done.current();
          return;
        }
      } else {
        const phase = (t % (2 * BREATH_MS)) / BREATH_MS;
        current.current = BREATH_TOP * easeInOut(phase <= 1 ? phase : 2 - phase);
        setP(current.current);
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [resolved]);

  return (
    <View style={styles.scrim} pointerEvents="none">
      <View style={styles.print}>
        <View style={[styles.well, { filter: look(p) }]}>
          <Image source={{ uri }} style={styles.image} resizeMode="cover" />
        </View>
      </View>
      <View style={styles.caption}>
        {!resolved && <ActivityIndicator color={PAPER} />}
        <Text style={styles.captionText} accessibilityLiveRegion="polite">
          {caption}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(43, 33, 64, 0.55)" },
  print: { padding: 12, backgroundColor: PAPER, borderWidth: 1.5, borderColor: INK },
  well: { width: 220, height: 293, backgroundColor: PAPER, overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  caption: { marginTop: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  captionText: { fontSize: 18, color: PAPER },
});
