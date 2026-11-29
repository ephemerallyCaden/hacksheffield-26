import React, { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View, type ImageSourcePropType } from "react-native";
import mapPalette from "../../../design/map/map-style.json";
import { feel } from "../feel/device";
import { cuePopout } from "../feel/feel";
import { BOB_HEIGHT, BOB_MS, keyMs, LOCAL_HEIGHT, POPOUT_KEYS, type PopoutKey } from "./popout";

type Props = {
  /** The Local's bundled card sprite, or `undefined` for a plain stand-in block. */
  sprite: ImageSourcePropType | undefined;
  /** Where the object is on screen, in dp: the Local stands on this point. */
  at: { x: number; y: number };
  onSettled: () => void;
};

/** The flat Local's height in dp. */
const SIZE = 180;

const EASINGS: Record<PopoutKey["easing"], (t: number) => number> = {
  EaseIn: Easing.in(Easing.cubic),
  EaseOut: Easing.out(Easing.cubic),
  Bounce: Easing.bounce,
};

/**
 * The flat pop-out (C2: no ARCore, no camera, or no surface): the Local's 2D sprite plays the same keys as the AR
 * pop-out (motion.md §3) at the object's screen position, then bobs. `lift` is in Local heights, so it scales with SIZE.
 */
export function FlatPopout({ sprite, at, onSettled }: Props) {
  const first = POPOUT_KEYS[0];
  const [scaleX] = useState(() => new Animated.Value(first.scaleXZ));
  const [scaleY] = useState(() => new Animated.Value(first.scaleY));
  const [lift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const steps = POPOUT_KEYS.slice(1).map((key, i) => {
      const timing = (value: Animated.Value, toValue: number) =>
        Animated.timing(value, { toValue, duration: keyMs(key) - keyMs(POPOUT_KEYS[i]), easing: EASINGS[key.easing], useNativeDriver: true });
      return Animated.parallel([timing(scaleX, key.scaleXZ), timing(scaleY, key.scaleY), timing(lift, -key.lift * SIZE)]);
    });
    const bob = (BOB_HEIGHT / LOCAL_HEIGHT) * SIZE;
    const bobbing = Animated.loop(
      Animated.sequence([
        Animated.timing(lift, { toValue: -bob, duration: BOB_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(lift, { toValue: 0, duration: BOB_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    console.log("AR-FIND flat popout");
    const cancelBeats = cuePopout(feel);
    Animated.sequence(steps).start(({ finished }) => {
      if (!finished) return;
      onSettled();
      bobbing.start();
    });
    return () => {
      cancelBeats();
      scaleX.stopAnimation();
      scaleY.stopAnimation();
      lift.stopAnimation();
    };
  }, [lift, onSettled, scaleX, scaleY]);

  const transform = [{ translateY: lift }, { scaleX }, { scaleY }];
  return (
    <View pointerEvents="none" style={[styles.stand, { left: at.x - SIZE / 2, top: at.y - SIZE }]}>
      {sprite ? (
        <Animated.Image source={sprite} resizeMode="contain" style={[styles.local, { transform }]} />
      ) : (
        <Animated.View style={[styles.local, styles.standIn, { transform }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stand: { position: "absolute", width: SIZE, height: SIZE },
  local: { width: SIZE, height: SIZE, transformOrigin: "50% 100%" },
  standIn: { backgroundColor: mapPalette.ramps.highlight.shade, borderRadius: 24 },
});
