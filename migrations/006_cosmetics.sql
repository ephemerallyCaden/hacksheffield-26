-- District shops (#233): the cosmetics each player owns, what they wear in each slot, and every purchase attempt
-- (keyed by the client's id, so a retried purchase buys once). Like every table, no latitude or longitude (AGENTS.md P1).

create table player_cosmetics (
  player_id uuid not null references players (id),
  cosmetic_id text not null,
  created_at timestamptz not null default now(),
  primary key (player_id, cosmetic_id)
);

create table equipped_cosmetics (
  player_id uuid not null references players (id),
  slot text not null check (slot in ('hat', 'outfit', 'accessory')),
  cosmetic_id text not null,
  primary key (player_id, slot),
  foreign key (player_id, cosmetic_id) references player_cosmetics (player_id, cosmetic_id)
);

create table purchases (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players (id),
  client_id uuid not null unique,
  cosmetic_id text not null,
  status text not null check (status in ('bought', 'owned', 'too-poor', 'wrong-district')),
  created_at timestamptz not null default now()
);
