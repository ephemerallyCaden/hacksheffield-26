import { cellToParent, getResolution, isValidCell, uncompactCells } from "h3-js";
import { z } from "zod";

const RESOLUTION = 9;

const valid = (cell: string) => isValidCell(cell) && getResolution(cell) <= RESOLUTION;

/**
 * A city's H3 res-9 cells, from its OpenStreetMap administrative boundary (`pipeline/city-cells.mjs`, #298): a cell is
 * the city's when its centre lies inside. `cells` is that set compacted (h3's `compactCells`), so a coarser cell
 * stands for all its res-9 descendants, and `total` is how many res-9 cells that is. It's public geography, shipped in
 * the app, which counts the revealed share on the phone (P1).
 */
export const City = z
  .strictObject({
    name: z.string().min(1),
    osmRelation: z.number().int().positive(),
    /** When the boundary was queried from OpenStreetMap, for the ODbL credit. */
    queried: z.iso.date(),
    total: z.number().int().positive(),
    cells: z.array(z.string().refine(valid, `an H3 cell of res ${RESOLUTION} or coarser`)).min(1),
  })
  .superRefine((city, ctx) => {
    if (!city.cells.every(valid)) return;
    const set = new Set(city.cells);
    city.cells.forEach((cell, i) => {
      for (let res = 0; res < getResolution(cell); res++) {
        if (set.has(cellToParent(cell, res))) ctx.addIssue({ code: "custom", path: ["cells", i], message: `${cell} is inside another cell of the set` });
      }
    });
    if (set.size !== city.cells.length) ctx.addIssue({ code: "custom", path: ["cells"], message: "duplicate cells" });
    const total = uncompactCells(city.cells, RESOLUTION).length;
    if (total !== city.total) ctx.addIssue({ code: "custom", path: ["total"], message: `the cells hold ${total} res-9 cells` });
  });
export type City = z.infer<typeof City>;
