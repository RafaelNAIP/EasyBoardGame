-- Phase R: per-IP fixed-window counter for the questions whose embeddings the server pays.
-- key is an HMAC of the IP (never the IP itself); old windows are deleted on every hit.
create table if not exists rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null,
  primary key (key, window_start)
);

create index if not exists rate_limits_window_idx on rate_limits (window_start);
