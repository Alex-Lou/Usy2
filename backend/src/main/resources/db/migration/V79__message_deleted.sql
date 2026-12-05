-- 🗑️ A message its sender deleted (MemoChat): « Message supprimé » at once for both (deleted_at);
-- for 30 s he may take it back; then its words, files and reactions are wiped for good (wiped),
-- only the « Message supprimé » mark stays in its place.
alter table message add column deleted_at timestamptz;
alter table message add column wiped boolean not null default false;

create index message_to_wipe_idx on message (deleted_at) where deleted_at is not null and not wiped;
