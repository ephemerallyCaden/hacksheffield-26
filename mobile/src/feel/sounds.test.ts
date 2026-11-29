import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { footstepFor, pressSound, SOUND_FILES, voiceFor } from "./sounds";

const SFX = path.join(import.meta.dirname, "..", "..", "assets", "sfx");

describe("the game's sounds (#497)", () => {
  it("clicks on every press: pills and the disc with click.wav, the small keys with tap.wav, all shipped files", () => {
    expect(pressSound("pill")).toBe("click.wav");
    expect(pressSound("disc")).toBe("click.wav");
    expect(pressSound("key")).toBe("tap.wav");
    expect(SOUND_FILES.length).toBeGreaterThanOrEqual(30);
    for (const sound of SOUND_FILES) expect(existsSync(path.join(SFX, sound)), sound).toBe(true);
  });

  it("steps on cobbles in town and on grass elsewhere, and gives each Local its own voice or its family's", () => {
    expect(footstepFor("town")).toBe("footstep-cobble.wav");
    expect(footstepFor("grass")).toBe("footstep-grass.wav");
    expect(footstepFor("woodland")).toBe("footstep-grass.wav");
    expect(voiceFor("traffic-cone", "street-furniture")).toBe("voice-traffic-cone.wav");
    expect(voiceFor("flower-bluebell", "flower-plant")).toBe("voice-flower-plant.wav");
    expect(voiceFor("statue-of-nobody", "nothing")).toBeNull();
    for (const sound of [footstepFor("town"), footstepFor("grass"), voiceFor("cat", "wildlife")]) {
      expect(SOUND_FILES as readonly string[]).toContain(sound);
    }
  });
});
