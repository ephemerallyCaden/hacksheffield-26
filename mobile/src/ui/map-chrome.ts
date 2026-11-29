/** What the map screen knows when it draws its chrome. */
export type MapChromeInput = {
  walking: boolean;
  /**
   * A hex entered for the first time, or a demo route's destination arrived in (#435), stirs ("Something stirs here")
   * until the player opens AR or says not now.
   */
  stirring: boolean;
  /** How the last `GET /api/me` went. */
  server: "loading" | "ok" | "unreachable";
  /** The map works here with no signal (#61). */
  offlineReady: boolean;
};

/** The map's chrome: which sheet it shows, and its notices. This module doesn't import react-native, so it runs under Node. */
export type MapChrome = {
  /** `rest`: the Walk disc; `walking`: the disc busy; `stirs`: Open AR, with Walk aside as "Not now". */
  sheet: "rest" | "walking" | "stirs";
  /** "Can't reach the server", with Try again. */
  unreachable: boolean;
  /** The off-grid chip. */
  offGrid: boolean;
};

/** Something stirring outranks the walk that found it: the sheet asks the player to open AR even mid-walk. */
export function mapChrome({ walking, stirring, server, offlineReady }: MapChromeInput): MapChrome {
  return {
    sheet: stirring ? "stirs" : walking ? "walking" : "rest",
    unreachable: server === "unreachable",
    offGrid: offlineReady,
  };
}
