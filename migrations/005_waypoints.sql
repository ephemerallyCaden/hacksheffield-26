-- Each player's Waypoints balance (#231), and the Waypoints each find paid (0 for misses and duplicates).

alter table players add column waypoints integer not null default 0 check (waypoints >= 0);
alter table finds add column waypoints integer not null default 0 check (waypoints >= 0);
