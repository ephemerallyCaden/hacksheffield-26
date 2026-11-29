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

/** A hex in both layers counts as a dead zone, the stronger warning. */
function areaOf(cell: string, { hints, deadZones }: SignalLayers): SignalWarning | null {
  if (deadZones.has(cell)) return "deadZone";
  return hints.has(cell) ? "hint" : null;
}

/** Warns once per area entered: moving between hexes of the same area doesn't warn again, leaving and coming back does. */
export function createSignalWatch(): SignalWatch {
  let current: SignalWarning | null = null;
  return {
    enter(cell, layers) {
      const area = areaOf(cell, layers);
      const entered = area !== current ? area : null;
      current = area;
      return entered;
    },
  };
}
