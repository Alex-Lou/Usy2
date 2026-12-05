-- ✎ MemoChat's sandbox, for the guardian alone (account n°1, see chat/SandboxService): a conversation
-- with nobody, to try things out. Never sent, never notified, never shown to the other account, and
-- apart from the real conversation (no search, gallery, export or memory reads this table).
-- echo: the copy that came back « as received » (Écho). asset_id: a GIF. « Vider » empties it.
create table sandbox_message (
    id         bigint generated always as identity primary key,
    owner_id   bigint        not null references app_user (id) on delete cascade,
    echo       boolean       not null default false,
    content    varchar(2000) not null default '',
    asset_id   bigint references asset (id) on delete set null,
    created_at timestamptz   not null default now()
);

create index sandbox_message_owner_idx on sandbox_message (owner_id, id);
create index sandbox_message_asset_idx on sandbox_message (asset_id) where asset_id is not null;
