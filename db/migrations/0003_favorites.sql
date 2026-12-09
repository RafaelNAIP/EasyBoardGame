-- Phase C2: each signed-in user's favorite games. One row per (user, game): saving twice keeps
-- the first created_at. game_id has no foreign key: the catalog lives in manuais/, and a game
-- that leaves it stays here (hidden by lib/core/favorites.ts, back if the game returns).
-- The foreign key to the user (delete with the account) comes in C3, with Better Auth's tables.
create table if not exists favorites (
  user_id text not null,
  game_id text not null,
  created_at timestamptz not null,
  primary key (user_id, game_id)
);
