import { getResolution, isValidCell } from "h3-js";
import { z } from "zod";

/** A valid H3 cell index at exactly `resolution`. */
export function H3Cell(resolution: number) {
  return z
    .string()
    .refine((cell) => isValidCell(cell) && getResolution(cell) === resolution, `a res-${resolution} H3 cell index`);
}
