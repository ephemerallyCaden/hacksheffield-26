import { describe, expect, it, vi } from "vitest";
import { BEATS, type Sfx } from "./beats";
import { AUDIO_MODE, createFeel, type FeelPlatform } from "./feel";

/** Lets the sounds' promises settle. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** The phone as `createFeel` sees it, recording what it vibrated and played flat; each flat sound resolves to `heard`. */
function phone(heard: Promise<boolean>) {
  const vibrated: (readonly number[])[] = [];
  const flat: Sfx[] = [];
  const platform: FeelPlatform = {
    vibrate: (pattern) => void vibrated.push(pattern),
    playSound: (sound) => {
      flat.push(sound);
      return heard;
    },
    log: () => {},
  };
  return { platform, vibrated, flat };
}

describe("feel (#288)", () => {
  it("mutes sound in the system's silent mode while the haptics still play", async () => {
    // Flat sounds: expo-audio suppresses playback while the ringer is silent or on vibrate.
    expect(AUDIO_MODE.playsInSilentMode).toBe(false);

    // In silent mode the print's thump isn't heard, so the Local's squeak doesn't play from the AR scene either.
    const silent = phone(Promise.resolve(false));
    const muted = createFeel(silent.platform);
    const silentScene = vi.fn();
    muted.play("resolve");
    await settle();
    muted.play("overshoot", silentScene);
    await settle();
    expect(silentScene).not.toHaveBeenCalled();
    expect(silent.vibrated).toEqual([BEATS.resolve.haptic, BEATS.overshoot.haptic]);

    // With the ringer on, the thump is heard and the squeak comes from the Local in AR.
    const ringing = phone(Promise.resolve(true));
    const loud = createFeel(ringing.platform);
    const scene = vi.fn();
    loud.play("resolve");
    await settle();
    loud.play("overshoot", scene);
    expect(scene).toHaveBeenCalledWith(BEATS.overshoot.sound);
    expect(ringing.flat).toEqual([BEATS.resolve.sound]);
    expect(ringing.vibrated).toEqual([BEATS.resolve.haptic, BEATS.overshoot.haptic]);
  });

  it("never blocks or delays the find flow: a beat returns at once, and a failed haptic or sound is logged", async () => {
    // A sound that never finishes: the beat has already buzzed and asked for its sound when it returns.
    const stalled = phone(new Promise<boolean>(() => {}));
    const feel = createFeel(stalled.platform);
    expect(feel.play("interact")).toBeUndefined();
    expect(stalled.vibrated).toEqual([BEATS.interact.haptic]);
    expect(stalled.flat).toEqual([BEATS.interact.sound]);

    // A phone without a vibrator, and a sound that fails to load: both logged, neither thrown into the find flow.
    const log = vi.fn();
    const broken = createFeel({
      vibrate: () => {
        throw new Error("no vibrator");
      },
      playSound: () => Promise.reject(new Error("decoder failed")),
      log,
    });
    broken.play("loot");
    await settle();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("no vibrator"));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("decoder failed"));
  });
});
