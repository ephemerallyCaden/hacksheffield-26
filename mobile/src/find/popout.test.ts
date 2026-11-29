import type { ViroAnimationChain, ViroRegisterableAnimation } from "@reactvision/react-viro";
import { describe, expect, it } from "vitest";
import { POPOUT_REST, POPOUT_START, popoutAnimations } from "./popout";

/** The steps of a registered sequence (`[["a", "b"]]`), resolved by name. */
function steps(animations: Record<string, ViroAnimationChain>, name: string): ViroRegisterableAnimation[] {
  const chain = animations[name];
  if (!Array.isArray(chain) || chain.length !== 1 || !Array.isArray(chain[0])) throw new Error(`${name} is not a sequence`);
  return chain[0].map((step) => {
    const animation = typeof step === "string" ? animations[step] : step;
    if (typeof animation !== "object" || Array.isArray(animation)) throw new Error(`${name} has a step that isn't an animation`);
    return animation;
  });
}

describe("the pop-out (#20)", () => {
  it("pops out of the object from scale 0, stretches ~1.3x, overshoots, squashes on landing and settles 0.10 m in front, facing the camera, in about 1.2 s", () => {
    const animations = popoutAnimations();
    const popout = steps(animations, "popout");

    expect(POPOUT_START.scale).toEqual([0, 0, 0]);
    expect(popout.reduce((ms, step) => ms + step.duration, 0)).toBe(1200);

    const scaleY = popout.map((step) => Number(step.properties.scaleY));
    expect(Math.max(...scaleY)).toBeCloseTo(1.3, 5);
    const peak = scaleY.indexOf(Math.max(...scaleY));
    expect(scaleY.slice(peak + 1).some((y) => y < 1)).toBe(true);
    const lifts = popout.map((step) => Number(step.properties.positionY));
    expect(Math.max(...lifts)).toBeGreaterThan(0);

    const settle = popout.at(-1)!.properties;
    expect([settle.scaleX, settle.scaleY, settle.scaleZ]).toEqual([1, 1, 1]);
    expect(settle.positionY).toBe(0);
    expect(settle.positionZ).toBeCloseTo(0.1, 5);
    expect(settle.rotateY).toBe(0);
    expect(POPOUT_REST).toEqual({ position: [0, 0, settle.positionZ], scale: [1, 1, 1], rotation: [0, 0, 0] });
  });

  it("bobs 2.5–3 cm up and down in a loop once it has settled", () => {
    const [up, down] = steps(popoutAnimations(), "bob");
    expect(Number(up.properties.positionY)).toBeGreaterThanOrEqual(0.025);
    expect(Number(up.properties.positionY)).toBeLessThanOrEqual(0.03);
    expect(down.properties.positionY).toBe(0);
  });
});
