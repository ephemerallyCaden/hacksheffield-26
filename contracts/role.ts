import { z } from "zod";
import type { ItemCategory } from "./item-category";

/** The 5 explorer roles (SPEC "Item categories and Local families"). */
export const Role = z.enum(["Architect", "Artist", "Naturalist", "Engineer", "Wanderer"]);
export type Role = z.infer<typeof Role>;

/** The role each item category's Locals give, one per category. */
export const CATEGORY_ROLE: Readonly<Record<ItemCategory, Role>> = {
  buildings: "Architect",
  "heritage-building": "Architect",
  "church-chapel": "Architect",
  "statue-monument": "Architect",
  signposts: "Architect",
  plaque: "Architect",
  "street-art-mural": "Artist",
  "public-sculpture-mosaic": "Artist",
  "ornate-door-window": "Artist",
  "independent-shopfront": "Artist",
  "street-piano": "Artist",
  tree: "Naturalist",
  "flower-plant": "Naturalist",
  wildlife: "Naturalist",
  water: "Naturalist",
  bridge: "Engineer",
  "industrial-relic": "Engineer",
  "old-transport": "Engineer",
  "street-furniture": "Engineer",
  viewpoint: "Wanderer",
  "hidden-path": "Wanderer",
  oddity: "Wanderer",
};
