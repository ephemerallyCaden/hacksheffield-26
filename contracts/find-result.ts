import { z } from "zod";
import { LocalKind } from "./local-catalogue";
import { Loot } from "./loot";

/** When and where a Local was met. */
export const Stamp = z.strictObject({ date: z.iso.date(), gridRef: z.string().min(1) });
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
