-- Schema v1 (#11). No table stores a latitude, longitude or trail: finds keep only their H3 cell (AGENTS.md P1).

create table players (
  id uuid primary key default gen_random_uuid(),
  device_id text not null unique,
  created_at timestamptz not null default now()
);

create table finds (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players (id),
  client_id uuid not null unique,
  h3 text not null,
  local_id text,
  marker text,
  simulated boolean not null default false,
  taken_at timestamptz,
  created_at timestamptz not null default now()
);

create index finds_player_id on finds (player_id);

create table loot (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players (id),
  find_id uuid not null references finds (id),
  kind text not null check (kind in ('badge', 'item')),
  loot_id text not null,
  name text not null,
  created_at timestamptz not null default now()
);

create index loot_player_id on loot (player_id);
