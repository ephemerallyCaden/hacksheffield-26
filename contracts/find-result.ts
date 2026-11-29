import { z } from "zod";
import { LocalKind } from "./local-catalogue";
import { Loot } from "./loot";
import { Role } from "./role";
import { Tier } from "./tier";

/** When and where a Local was met. `place` (the hex's place name) is set from phase 2. */
export const Stamp = z.strictObject({
  date: z.iso.date(),
  gridRef: z.string().min(1),
  place: z.string().min(1).optional(),
});
export type Stamp = z.infer<typeof Stamp>;

/** The server's answer to a find. `local` is present only when the status is `local`. */
export const FindResult = z
  .strictObject({
    status: z.enum(["local", "miss", "developing"]),
    local: z
      .strictObject({
        localId: z.string().min(1),
        kind: LocalKind,
        name: z.string().min(1),
        tier: Tier.optional(),
        stamp: Stamp,
        loot: z.array(Loot),
        /** Phase 3: the Waypoints this find earned. */
        waypoints: z.number().int().min(0).optional(),
        /** Phase 3: the Local's line about the real place. */
        placeLore: z.string().min(1).optional(),
        xpGained: z.number().int().min(0).optional(),
        totalXp: z.number().int().min(0).optional(),
        level: z.number().int().min(1).optional(),
        levelUp: z.boolean().optional(),
        role: Role.optional(),
        /** The player's count for `role` after this find. */
        roleCount: z.number().int().min(0).optional(),
        title: z.string().min(1).optional(),
        titleChanged: z.boolean().optional(),
        /** How many times the player has met this Local, this meeting included. */
        timesMet: z.number().int().min(1).optional(),
        /** Whether the player had met this Local before: a repeat drops no badge and pays no Waypoints. */
        repeat: z.boolean().optional(),
      })
      .optional(),
  })
  .refine((result) => (result.status === "local") === (result.local !== undefined), {
    message: "local is set exactly when status is local",
    path: ["local"],
  });
export type FindResult = z.infer<typeof FindResult>;
