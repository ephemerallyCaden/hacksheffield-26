import { z } from "zod";
import { LocalKind } from "./local-catalogue";
import { Loot } from "./loot";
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
    status: z.enum(["local", "miss", "developing", "duplicate"]),
    local: z
      .strictObject({
        localId: z.string().min(1),
        kind: LocalKind,
        name: z.string().min(1),
        tier: Tier.optional(),
        stamp: Stamp,
        loot: z.array(Loot),
      })
      .optional(),
  })
  .refine((result) => (result.status === "local") === (result.local !== undefined), {
    message: "local is set exactly when status is local",
    path: ["local"],
  });
export type FindResult = z.infer<typeof FindResult>;
