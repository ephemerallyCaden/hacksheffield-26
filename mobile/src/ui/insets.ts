import { StatusBar } from "react-native";
import { layout } from "./theme";

/** The app draws edge to edge: the status bar's height at the top (the token's 28 dp where Android doesn't report one). */
export const statusBarHeight = StatusBar.currentHeight ?? layout.statusBar;

/** The gesture bar's inset at the bottom. */
export const gestureInset = layout.gestureBar;
