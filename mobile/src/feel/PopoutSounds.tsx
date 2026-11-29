import React, { useEffect, useState } from "react";
import { ViroSpatialSound } from "@reactvision/react-viro";
import { LOCAL_HEIGHT, POPOUT_REST } from "../find/popout";
import type { Sfx } from "./beats";
import { feel, SFX_SOURCES } from "./device";
import { cuePopout } from "./feel";

/** Where the sounds come from, in the anchor's frame: the middle of the Local where it lands (motion.md §3). */
const AT: [number, number, number] = [0, LOCAL_HEIGHT / 2, POPOUT_REST.position[2]];

/**
 * The pop-out's beats in AR (#288): the squeak at the overshoot and the bump on landing, each played by a
 * `ViroSpatialSound` at the Local, so it comes from the object. Mount it in the Local's anchor node; the cues start
 * when `running` turns true, with the pop-out keys. The Local's `voice` (#497) comes from it as it lands.
 */
export function PopoutSounds({ running, voice }: { running: boolean; voice?: Sfx | null }) {
  const [playing, setPlaying] = useState<Sfx[]>([]);

  useEffect(() => {
    if (!running) return;
    return cuePopout(feel, (sound) => setPlaying((sounds) => [...sounds, sound]), voice);
  }, [running, voice]);

  const stop = (sound: Sfx) => setPlaying((sounds) => sounds.filter((s) => s !== sound));

  return (
    <>
      {playing.map((sound) => (
        <ViroSpatialSound
          key={sound}
          source={SFX_SOURCES[sound]}
          position={AT}
          onFinish={() => stop(sound)}
          onError={(e) => {
            console.warn(`FEEL spatial ${sound} failed (${JSON.stringify(e.nativeEvent)})`);
            stop(sound);
          }}
        />
      ))}
    </>
  );
}
