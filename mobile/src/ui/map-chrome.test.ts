import { describe, expect, it } from "vitest";
import { mapChrome, type MapChromeInput } from "./map-chrome";

const REST: MapChromeInput = { walking: false, stirring: false, server: "ok", offlineReady: false };

describe("the map's chrome (#311)", () => {
  it("makes Simulate walk the disc at rest, busy while walking, and Open AR with Walk aside on 'Something stirs here'", () => {
    expect(mapChrome(REST).sheet).toBe("rest");
    expect(mapChrome({ ...REST, walking: true }).sheet).toBe("walking");
    expect(mapChrome({ ...REST, walking: true, stirring: true }).sheet).toBe("stirs");
  });

  it("shows 'Can't reach the server' when the server can't be reached, and the off-grid chip when the app is offline-ready", () => {
    expect(mapChrome(REST)).toMatchObject({ unreachable: false, offGrid: false });
    expect(mapChrome({ ...REST, server: "loading" }).unreachable).toBe(false);
    expect(mapChrome({ ...REST, server: "unreachable" }).unreachable).toBe(true);
    expect(mapChrome({ ...REST, offlineReady: true }).offGrid).toBe(true);
  });
});
