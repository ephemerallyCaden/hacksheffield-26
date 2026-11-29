import Storage from "expo-sqlite/kv-store";
import React, { useCallback, useRef, useState, type ReactElement } from "react";
import { NoticeModal } from "./NoticeModal";
import { createOnceNotice } from "./once";

const FIRST_INTERACT = {
  title: "Your snapshots go to Google",
  body:
    "When you press Interact, the game sends a snapshot of the AR view to Google's Gemini free tier to work out what " +
    "you found, or to Groq when Gemini is busy. Google may use these snapshots to improve its products, so keep faces " +
    "and anything private out of the frame.",
};

const firstInteract = createOnceNotice(Storage, "first-interact");

/**
 * The one-time notice before the first Interact (#64). The AR screen renders `notice` and awaits `beforeInteract()` on a
 * tap on a "!", before the snapshot (#20). It resolves at once when the player has already pressed OK on this phone,
 * otherwise once they do.
 */
export function useFirstInteractNotice(): { beforeInteract: () => Promise<void>; notice: ReactElement } {
  const [visible, setVisible] = useState(false);
  const waiting = useRef<(() => void)[]>([]);

  const beforeInteract = useCallback(async () => {
    if (!(await firstInteract.pending())) return;
    await new Promise<void>((resolve) => {
      waiting.current.push(resolve);
      setVisible(true);
    });
  }, []);

  const ok = useCallback(() => {
    setVisible(false);
    void firstInteract.acknowledge();
    for (const resolve of waiting.current.splice(0)) resolve();
  }, []);

  return { beforeInteract, notice: <NoticeModal visible={visible} {...FIRST_INTERACT} onOk={ok} /> };
}
