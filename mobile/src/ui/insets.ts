import { useMemo } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { chromeInsets, type Insets } from "./safe-area";

/**
 * The app draws edge to edge, so the chrome keeps clear of the system bars with Android's real insets: the status bar
 * at the top and the navigation bar, gesture or 3-button, at the bottom. Needs the `SafeAreaProvider` in `App`.
 */
export function useInsets(): Insets {
  const { top, bottom } = useSafeAreaInsets();
  return useMemo(() => chromeInsets({ top, bottom }), [top, bottom]);
}
