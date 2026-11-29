import { describe, expect, it } from "vitest";
import { PublicProfile } from "../../../contracts/public-profile";
import moJson from "../../../fixtures/public-profile/caf89017-d083-48b0-8031-405e1839499f.v1.json";
import { initialPlayer, playerReducer } from "./player";

const MO = PublicProfile.parse(moJson);

describe("a player's profile (#371)", () => {
  it("shows their name, level, title, XP, local status, the Locals they've met with each one's tier, their badges and their explored areas", () => {
    const loaded = playerReducer(initialPlayer, { type: "loaded", player: { kind: "player", profile: MO } });
    expect(loaded.status).toBe("ready");
    if (loaded.status !== "ready") throw new Error(`not ready: ${loaded.status}`);
    const { player } = loaded;
    expect(player).toMatchObject({
      playerId: MO.playerId,
      displayName: "Meersbrook Mo",
      level: 6,
      title: "Artist-Naturalist",
      xp: "823 XP",
      localStatus: "Sheffield Local",
      standing: 1,
      explored: "8 areas · 15 finds",
    });
    expect(player.locals.map((local) => [local.name, local.tier, local.tierName, local.timesMet])).toEqual(
      MO.localsMet.map((local) => [
        local.name,
        local.tier,
        local.tier[0]!.toUpperCase() + local.tier.slice(1),
        local.timesMet === 1 ? "Met once" : `Met ${local.timesMet} times`,
      ]),
    );
    expect(player.locals[2]).toMatchObject({ name: "Corny", tierName: "Rare", timesMet: "Met 4 times" });
    expect(player.badges).toEqual(MO.badges);
    expect(player.areas).toEqual(MO.areas);
  });

  it("opens loading; a fetch that fails or times out shows an error with Try again (C2), and an unknown player says so", () => {
    expect(initialPlayer).toEqual({ status: "loading" });
    const timedOut = playerReducer(initialPlayer, { type: "loaded", player: { kind: "timeout" } });
    expect(timedOut).toEqual({ status: "error", message: "Their profile took too long to answer." });
    expect(playerReducer(timedOut, { type: "retry" })).toEqual({ status: "loading" });
    expect(playerReducer(initialPlayer, { type: "loaded", player: { kind: "missing" } })).toEqual({
      status: "missing",
      message: "This player isn’t on the leaderboard any more.",
    });
  });
});
