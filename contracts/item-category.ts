import { z } from "zod";

/** The 22 item categories, one Local family each (SPEC "Item categories and Local families"). */
export const ItemCategory = z.enum([
  "buildings",
  "heritage-building",
  "church-chapel",
  "statue-monument",
  "signposts",
  "plaque",
  "street-art-mural",
  "public-sculpture-mosaic",
  "ornate-door-window",
  "independent-shopfront",
  "street-piano",
  "tree",
  "flower-plant",
  "wildlife",
  "water",
  "bridge",
  "industrial-relic",
  "old-transport",
  "street-furniture",
  "viewpoint",
  "hidden-path",
  "oddity",
]);
export type ItemCategory = z.infer<typeof ItemCategory>;
