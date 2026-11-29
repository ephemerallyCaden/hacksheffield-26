import type { ViroAnimationChain } from "@reactvision/react-viro";

type Vec3 = [number, number, number];

/** A node's transform at one end of the pop-out, in its parent's frame (`z` points from the anchor to the camera). */
export type Pose = { position: Vec3; scale: Vec3; rotation: Vec3 };

/** Hidden inside the object, turned side-on. */
export const POPOUT_START: Pose = { position: [0, 0, 0], scale: [0, 0, 0], rotation: [0, 0, 0] };

/** At rest in front of the object, facing the camera. */
export const POPOUT_REST: Pose = { position: [0, 0, 0], scale: [0, 0, 0], rotation: [0, 0, 0] };

/** The Viro animations of a pop-out: `popout` (the one-shot sequence) and `bob` (the idle loop), for `registerAnimations`. */
export function popoutAnimations(): Record<string, ViroAnimationChain> {
  throw new Error("not implemented");
}
