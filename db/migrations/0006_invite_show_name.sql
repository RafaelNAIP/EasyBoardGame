-- Phase G4: whether the shop or community agreed to have its name shown on the chat screen
-- ("Acesso oferecido por ..."). Off unless the owner says so when creating the invite.
alter table invites add column if not exists show_name boolean not null default false;
