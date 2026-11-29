import type { ViroAnimationChain, ViroRegisterableAnimation } from "@reactvision/react-viro";

type Vec3 = [number, number, number];

/** A node's transform at one end of the pop-out, in its parent's frame (`z` points from the anchor to the camera). */
type Pose = { position: Vec3; scale: Vec3; rotation: Vec3 };

/** A Viro easing (the renderer's `VROTimingFunction`s). */
type Easing = "EaseIn" | "EaseOut" | "Bounce";

/** One key of the pop-out, as `design/motion.md` §3 tabulates it: frames at 30 fps, `lift` in Local heights, `forward` in metres. */
export type PopoutKey = { frame: number; scaleY: number; scaleXZ: number; lift: number; forward: number; yaw: number; easing: Easing };

/** A Local's model is about 50 cm tall (`design/creatures/STYLE.md` rule 2); in AR it shows at `LOCAL_SCALE`. */
export const LOCAL_HEIGHT = 0.5;

/**
 * In AR a Local shows at half its native size, about 25 cm tall: the art owner's decision (2026-11-29), which overrides
 * `design/creatures/STYLE.md` rule 2 ("the app never rescales it") for AR. The pop-out's outer node applies it, so the
 * keyframes' hops, settle step and bob scale with the Local.
 */
export const LOCAL_SCALE = 0.5;

/** The yaw (degrees) the Local turns from, to face the camera between f14 and f20 (motion.md §3, "Turn"). */
const TURN_FROM = 60;

/** The idle bob after the settle: 2.75 cm (#6's spike asked for 2.5–3 cm), over a 2.4 s cycle. */
export const BOB_HEIGHT = 0.0275;
export const BOB_MS = 1_200;

/** How long after the settle the loot drops in by itself (motion.md §3, "Name"). */
export const LOOT_DELAY_MS = 1_400;

const FPS = 30;

/** motion.md §3: hide, anticipation, burst, overshoot, land, two decaying hops, settle. */
export const POPOUT_KEYS: readonly PopoutKey[] = [
  { frame: 0, scaleY: 0, scaleXZ: 0, lift: 0, forward: 0, yaw: TURN_FROM, easing: "EaseOut" },
  { frame: 5, scaleY: 0.42, scaleXZ: 0.72, lift: 0, forward: 0, yaw: TURN_FROM, easing: "EaseOut" },
  { frame: 10, scaleY: 1.3, scaleXZ: 0.88, lift: 0.2, forward: 0.04, yaw: TURN_FROM, easing: "EaseOut" },
  { frame: 14, scaleY: 1.1, scaleXZ: 1.1, lift: 0.35, forward: 0.07, yaw: TURN_FROM, easing: "EaseOut" },
  { frame: 20, scaleY: 0.8, scaleXZ: 1.12, lift: 0, forward: 0.1, yaw: 0, easing: "EaseIn" },
  { frame: 23, scaleY: 1.05, scaleXZ: 0.98, lift: 0.16, forward: 0.1, yaw: 0, easing: "EaseOut" },
  { frame: 26, scaleY: 0.9, scaleXZ: 1.05, lift: 0, forward: 0.1, yaw: 0, easing: "EaseIn" },
  { frame: 28, scaleY: 1.02, scaleXZ: 0.99, lift: 0.07, forward: 0.1, yaw: 0, easing: "EaseOut" },
  { frame: 30, scaleY: 0.95, scaleXZ: 1.03, lift: 0, forward: 0.1, yaw: 0, easing: "EaseIn" },
  { frame: 36, scaleY: 1, scaleXZ: 1, lift: 0, forward: 0.1, yaw: 0, easing: "Bounce" },
];

/** A key's time in ms; each step's duration is the difference, so the steps add up to exactly the last key's time. */
export const keyMs = (key: PopoutKey) => Math.round((key.frame * 1000) / FPS);

const poseOf = (key: PopoutKey): Pose => ({
  position: [0, key.lift * LOCAL_HEIGHT, key.forward],
  scale: [key.scaleXZ, key.scaleY, key.scaleXZ],
  rotation: [0, key.yaw, 0],
});

/** Hidden inside the object, turned side-on. */
export const POPOUT_START = poseOf(POPOUT_KEYS[0]);

/** At rest in front of the object, facing the camera. */
export const POPOUT_REST = poseOf(POPOUT_KEYS[POPOUT_KEYS.length - 1]);

/** The Viro animations of a pop-out: `popout` (the one-shot sequence) and `bob` (the idle loop), for `registerAnimations`. */
export function popoutAnimations(): Record<string, ViroAnimationChain> {
  const animations: Record<string, ViroAnimationChain> = {};
  const names: string[] = [];
  POPOUT_KEYS.slice(1).forEach((key, i) => {
    const step: ViroRegisterableAnimation = {
      duration: keyMs(key) - keyMs(POPOUT_KEYS[i]),
      easing: key.easing,
      properties: {
        scaleX: key.scaleXZ,
        scaleY: key.scaleY,
        scaleZ: key.scaleXZ,
        positionY: key.lift * LOCAL_HEIGHT,
        positionZ: key.forward,
        rotateY: key.yaw,
      },
    };
    names.push(`popout-${i + 1}`);
    animations[`popout-${i + 1}`] = step;
  });
  animations.popout = [names];
  animations["bob-up"] = { duration: BOB_MS, easing: "EaseInEaseOut", properties: { positionY: BOB_HEIGHT } };
  animations["bob-down"] = { duration: BOB_MS, easing: "EaseInEaseOut", properties: { positionY: 0 } };
  animations.bob = [["bob-up", "bob-down"]];
  return animations;
}
