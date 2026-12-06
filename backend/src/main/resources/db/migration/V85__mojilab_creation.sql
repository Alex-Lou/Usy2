-- (⚗) Mojilab: each person's own creations (kaomoji and drawn stickers), private to their account.
-- A creation is a recipe (jsonb, checked and rewritten by the server: mojilab/MojilabRecipes), drawn
-- by the phone; never an image or HTML sent by someone. The phone names each one (client_id), so
-- sending the same one again changes it instead of making a second one (offline, then synced).
-- Removed ones are kept as a mark (deleted_at) so the other phones of the account learn it.
create table mojilab_creation (
    id         bigserial primary key,
    owner_id   bigint      not null references app_user (id) on delete cascade,
    client_id  uuid        not null,
    kind       varchar(8)  not null check (kind in ('kao', 'sticker')),
    recipe     jsonb       not null,
    recipe_v   smallint    not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    deleted_at timestamptz,
    constraint mojilab_creation_owner_client unique (owner_id, client_id)
);
create index mojilab_creation_owner_updated on mojilab_creation (owner_id, updated_at);
