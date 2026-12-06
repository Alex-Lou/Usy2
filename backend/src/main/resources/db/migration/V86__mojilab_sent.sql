-- (⚗) Mojilab stickers sent into the conversation: a frozen copy of the recipe (changing or removing the
-- creation afterwards changes nothing that was sent). The message (or the reaction) holds only its short
-- code, « ⚗ » and the id in base 36 (mojilab/MojilabCode); the two of the conversation can read it.
create table mojilab_sent (
    id         bigserial primary key,
    sender_id  bigint      not null references app_user (id) on delete cascade,
    recipe     jsonb       not null,
    recipe_v   smallint    not null,
    created_at timestamptz not null
);
