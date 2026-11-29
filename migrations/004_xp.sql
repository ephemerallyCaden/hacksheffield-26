-- The XP each find earned (#68). 0 for misses, duplicates and finds made before XP existed.

alter table finds add column xp integer not null default 0 check (xp >= 0);
