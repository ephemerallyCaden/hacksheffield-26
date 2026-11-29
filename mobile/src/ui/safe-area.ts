import tokens from "../../../design/ui/tokens.json";

/** Insets in dp from the top and bottom screen edges. This module doesn't import react-native, so it runs under Node. */
export type Insets = { top: number; bottom: number };

/**
 * The room the chrome leaves for the system bars, from the insets Android reports: the status bar at the top and the
 * navigation bar at the bottom (48 dp with 3-button navigation), never less than the design's 28 dp status bar and
 * 24 dp gesture area.
 */
export function chromeInsets(system: Insets): Insets {
  return { top: Math.max(system.top, tokens.layout.statusBar), bottom: Math.max(system.bottom, tokens.layout.gestureBar) };
}
