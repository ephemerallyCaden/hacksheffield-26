-- Loot is badges only since the economy change (#230, #247): drop the stored item rows and stop new ones.

delete from loot where kind = 'item';
alter table loot drop constraint loot_kind_check;
alter table loot add constraint loot_kind_check check (kind = 'badge');
