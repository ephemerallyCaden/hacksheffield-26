-- The tier of each find's Local and of each loot item (#58). Null for finds made before tiers existed.

alter table finds add column tier text check (tier in ('common', 'uncommon', 'rare', 'legendary'));
alter table loot add column tier text check (tier in ('common', 'uncommon', 'rare', 'legendary'));
