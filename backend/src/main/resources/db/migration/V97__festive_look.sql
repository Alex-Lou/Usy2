-- 🎄 Réglages › Ambiance de Noël (account n°1 alone switches it; both see it): MemoCat and MemoChat
-- dressed for Christmas, and which touches (snow, garland of lights, colours). One row at most; no
-- row: off. Nothing else is read or changed by it: each person's colours and MemoCat's style stay.
create table festive_look (
    id         smallint primary key check (id = 1),
    christmas  boolean     not null default false,
    snow       boolean     not null default true,
    lights     boolean     not null default true,
    colors     boolean     not null default true,
    updated_at timestamptz not null default now()
);
