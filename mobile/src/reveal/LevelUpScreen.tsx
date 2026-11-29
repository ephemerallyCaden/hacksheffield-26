import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Modal, StyleSheet, View } from "react-native";
import { feel } from "../feel/device";
import { Tag } from "../ui/Chip";
import { XpBar } from "../ui/HudBar";
import { useInsets } from "../ui/insets";
import { Paper } from "../ui/Paper";
import { Pill } from "../ui/Pill";
import { Sparkle } from "../ui/Sparkle";
import { Figures, UiText } from "../ui/Text";
import { TextButton } from "../ui/TextButton";
import { layout, motion as motionTokens, space } from "../ui/theme";
import { easeOut, useEnter, useMotion } from "../ui/useMotion";
import type { LevelUpMoment } from "./levelup";
import { RISE } from "./RevealBeats";

/** When each part arrives (motion.md §6), in ms after the moment opens: the level number develops, the XP gain fills, the new title rises. */
const LEVEL_AT = 300;
const XP_AT = 1000;
const TITLE_AT = 1400;
/** The develop reaches silver, here full ink, this far through (motion.md §0). */
const SILVER_AT = 0.6;

/**
 * The large XP rule, the find's gain filling it in amber over the `base` duration from `XP_AT`; with reduce motion it's
 * full at once. Only this rule re-renders as it fills.
 */
function FillingXpBar({ gain }: { gain: number }) {
  const ms = useMotion().duration("base");
  const [fill, setFill] = useState(0);
  useEffect(() => {
    if (ms === 0) return;
    const t = new Animated.Value(0);
    const id = t.addListener(({ value }) => setFill(value * gain));
    const run = Animated.timing(t, { toValue: 1, duration: ms, delay: XP_AT, easing: easeOut, useNativeDriver: false });
    run.start();
    return () => {
      run.stop();
      t.removeListener(id);
    };
  }, [gain, ms]);
  return <XpBar fill={0} gain={ms === 0 ? gain : fill} large />;
}

/** "Level N", its ink coming up out of the paper: a tone ramp on ink type, with no colour stage (motion.md §0, §6). */
function DevelopingLevel({ level }: { level: number }) {
  const t = useEnter("develop", LEVEL_AT);
  const ink = t.interpolate({ inputRange: [0, SILVER_AT, 1], outputRange: [0, 1, 1] });
  const text = `Level ${level}`;
  return (
    <View>
      <UiText variant="display" tone="pencil" style={styles.latent}>
        {text}
      </UiText>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: ink }]}>
        <UiText variant="display">{text}</UiText>
      </Animated.View>
    </View>
  );
}

type Props = {
  moment: LevelUpMoment;
  /** Continue, or the back button: back to the loot. */
  onContinue: () => void;
  onJournal: () => void;
};

/**
 * The level-up moment (#69, motion.md §6, `design/screens/progress-levelup`), full-bleed on graph paper once a find
 * levels the player up: sparkles twinkle, "Level N" develops, the find's "+N XP" fills the new level's bar in amber,
 * then the new title rises, with the one it replaces and "+1 <Role>". It thumps as it opens, and TalkBack reads it whole.
 */
export function LevelUpScreen({ moment, onContinue, onJournal }: Props) {
  const { top, bottom } = useInsets();
  const motion = useMotion();
  const rise = useEnter("base", TITLE_AT);
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });
  const caption = [moment.title?.was && `was ${moment.title.was}`, moment.role].filter(Boolean).join(" · ");

  useEffect(() => {
    feel.play("resolve");
    AccessibilityInfo.announceForAccessibility(moment.label);
  }, [moment.label]);

  return (
    <Modal visible transparent animationType={motion.loops ? "fade" : "none"} statusBarTranslucent navigationBarTranslucent onRequestClose={onContinue}>
      <Paper ground="grid" style={[styles.page, { paddingTop: top + space.xl, paddingBottom: bottom + space.lg }]}>
        <View style={styles.moment} accessible accessibilityRole="header" accessibilityLabel={moment.label}>
          <Sparkle size={28} twinkle style={[styles.sparkle, styles.topLeft]} />
          <Sparkle size={18} twinkle style={[styles.sparkle, styles.left]} />
          <Sparkle size={28} twinkle style={[styles.sparkle, styles.right]} />
          <Sparkle size={18} twinkle style={[styles.sparkle, styles.topRight]} />
          <DevelopingLevel level={moment.level} />
          <View style={styles.xp}>
            <Tag label={moment.gained} />
            <Figures variant="label">{moment.figure}</Figures>
          </View>
          <View style={styles.bar}>
            <FillingXpBar gain={moment.fill} />
          </View>
          {(moment.title || caption) && (
            <Animated.View style={[styles.title, { opacity: rise, transform: [{ translateY }] }]}>
              {moment.title && (
                <>
                  <UiText variant="caption" tone="pencil">
                    New title
                  </UiText>
                  <UiText variant="headline" style={styles.centred} numberOfLines={2}>
                    {moment.title.now}
                  </UiText>
                </>
              )}
              {caption !== "" && (
                <UiText variant="caption" tone="pencil" style={styles.centred}>
                  {caption}
                </UiText>
              )}
            </Animated.View>
          )}
        </View>
        <View style={styles.actions}>
          <Pill label="Continue" large wide sparkle onPress={onContinue} />
          <TextButton label="Journal" onPress={onJournal} />
        </View>
      </Paper>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: layout.margin, justifyContent: "space-between" },
  moment: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  latent: { opacity: motionTokens.develop.latent.opacity },
  sparkle: { position: "absolute" },
  topLeft: { top: "18%", left: "14%" },
  left: { top: "28%", left: "26%" },
  right: { top: "32%", right: "18%" },
  topRight: { top: "22%", right: "30%" },
  xp: { flexDirection: "row", alignItems: "center", gap: space.sm },
  bar: { alignSelf: "stretch", paddingHorizontal: space.md },
  title: { alignItems: "center", gap: space.xs, marginTop: space.lg },
  centred: { textAlign: "center" },
  actions: { alignItems: "center", gap: space.sm },
});
