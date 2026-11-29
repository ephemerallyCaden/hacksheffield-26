import React, { createContext, useContext, useEffect, type ReactNode } from "react";
import { useFonts } from "expo-font";
import type { FontName } from "./theme";

/** Every static face `design/ui/tokens.json` names, bundled from `mobile/assets/fonts` (OFL 1.1, see ATTRIBUTION.md). */
const FACES = {
  "AtkinsonHyperlegibleNext-Regular": require("../../assets/fonts/AtkinsonHyperlegibleNext-Regular.ttf"),
  "AtkinsonHyperlegibleNext-SemiBold": require("../../assets/fonts/AtkinsonHyperlegibleNext-SemiBold.ttf"),
  "AtkinsonHyperlegibleNext-ExtraBold": require("../../assets/fonts/AtkinsonHyperlegibleNext-ExtraBold.ttf"),
  "AtkinsonHyperlegibleNext-Italic": require("../../assets/fonts/AtkinsonHyperlegibleNext-Italic.ttf"),
  "AtkinsonHyperlegibleMono-Medium": require("../../assets/fonts/AtkinsonHyperlegibleMono-Medium.ttf"),
} satisfies Record<FontName, number>;

const FontsLoaded = createContext(false);

/** Loads the UI font at start-up. Text renders in the system font until it has loaded, or for good if it fails. */
export function FontsProvider({ children }: { children: ReactNode }) {
  const [loaded, error] = useFonts(FACES);

  useEffect(() => {
    if (error) console.log(`UI-FONT failed to load, using the system font: ${error.message}`);
  }, [error]);

  return <FontsLoaded.Provider value={loaded}>{children}</FontsLoaded.Provider>;
}

/** Whether the UI font has loaded; `textStyle` takes it. */
export function useFontsLoaded(): boolean {
  return useContext(FontsLoaded);
}
