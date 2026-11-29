-- Social (#370): each player's display name on the leaderboard (unset until players can choose one), and which players
-- are demo players from `npm run db:seed-demo` (`-- --remove` deletes them and every row that belongs to them).
-- Still no latitude, longitude or trail (AGENTS.md P1).

alter table players add column display_name text check (char_length(display_name) between 1 and 40);
alter table players add column demo boolean not null default false;
