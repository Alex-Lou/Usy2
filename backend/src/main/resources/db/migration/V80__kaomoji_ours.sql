-- (◕ᴗ◕) The kaomoji made in MemoChat's workshop, shared by both (« ★ Les nôtres », see
-- kaomoji/KaomojiService): its text (once), its colour (a hue, 0 to 359) and its way of living,
-- and who made it. In « Tout télécharger » like the rest of what they write.
create table kaomoji_ours (
    id         bigserial primary key,
    kaomoji    varchar(64) not null unique,
    hue        smallint    not null check (hue between 0 and 359),
    life       varchar(12) not null default '' check (life in ('', 'bounce', 'sway', 'beat', 'float', 'tremble')),
    created_by bigint      not null references app_user (id) on delete cascade,
    created_at timestamptz not null default now()
);
