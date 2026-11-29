-- The demo device (#398): which finds are the past finds `npm run db:seed-demo -- --device <id>` gave a real device's
-- player, so `-- --remove` deletes them (and their badges) without touching the finds that player made itself.
-- Still no latitude, longitude or trail (AGENTS.md P1).

alter table finds add column demo boolean not null default false;
