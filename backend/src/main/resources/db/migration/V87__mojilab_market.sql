-- (⇄) Mojilab's common market: what each one deposits there, a frozen copy of the recipe, until its owner
-- withdraws it. Taking it copies it into one's own creations (mojilab_creation, named from the deposit),
-- once; what was taken stays when the deposit is withdrawn. Deposited again: the same one, back on top.
create table mojilab_market (
    id           bigserial primary key,
    owner_id     bigint      not null references app_user (id) on delete cascade,
    client_id    uuid        not null,
    kind         varchar(8)  not null,
    recipe       jsonb       not null,
    recipe_v     smallint    not null,
    deposited_at timestamptz not null,
    withdrawn_at timestamptz,
    constraint mojilab_market_once unique (owner_id, client_id)
);

create index mojilab_market_shown on mojilab_market (deposited_at desc, id desc) where withdrawn_at is null;
