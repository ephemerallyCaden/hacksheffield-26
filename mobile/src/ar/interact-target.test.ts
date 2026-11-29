import { describe, expect, it } from "vitest";
import type { Marker } from "../../../contracts/marker";
import { interactTarget } from "./placement";

/** A 400 × 800 dp screen at pixel ratio 3, so `project()` answers in a 1200 × 2400 px frame. */
const SCREEN = { width: 400, height: 800 };
const RATIO = 3;

const marker = (label: string, box: Marker["box"]): Marker => ({ label, confidence: 0.8, box, anchor: [0, 0, -1], source: "detected" });

/** `arSceneNavigator.project()`'s Android answer for a point at (x, y) dp. */
const at = (x: number, y: number) => ({ screenPosition: [x * RATIO, y * RATIO] });

describe("what Interact and the hint act on (#20, review r1.1)", () => {
  it("acts only on a '!' that projects onto the screen now, never on one the player has turned away from", () => {
    // The cone was first detected dead centre, but the player has turned away: its "!" now projects off screen.
    const cone = marker("traffic-cone", { x: 160, y: 340, width: 80, height: 120 });
    expect(interactTarget([{ marker: cone, projection: at(-300, 400) }], SCREEN, RATIO, false)).toBeNull();
    expect(interactTarget([{ marker: cone, projection: null }], SCREEN, RATIO, false)).toBeNull();

    expect(interactTarget([{ marker: cone, projection: at(210, 380) }], SCREEN, RATIO, false)).toEqual({ marker: cone });
  });

  it("with no surface found, an off-screen '!' still isn't chosen: the find pops out flat", () => {
    const cone = marker("traffic-cone", { x: 160, y: 340, width: 80, height: 120 });
    expect(interactTarget([{ marker: cone, projection: at(-300, 400) }], SCREEN, RATIO, true)).toBe("flat");
  });
});
