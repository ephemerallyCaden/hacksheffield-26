/** The stronger warning shown on entering a hidden-gem hint area or a dead-zone area. */
export type SignalWarning = "hint" | "deadZone";

/** The hint and dead-zone hexes (`GET /api/map`, #62). */
export interface SignalLayers {
  hints: ReadonlySet<string>;
  deadZones: ReadonlySet<string>;
}

export interface SignalWatch {
  /** Feeds the hex the player stands in; returns the warning to show when it has just entered a hint or dead-zone area. */
  enter(cell: string, layers: SignalLayers): SignalWarning | null;
}

export function createSignalWatch(): SignalWatch {
  throw new Error("not implemented");
}
