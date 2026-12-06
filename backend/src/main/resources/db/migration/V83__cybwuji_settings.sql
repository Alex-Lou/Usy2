-- (✦) The Cybwuji (the app's own neon characters), each person's way with them, the same on all
-- their devices: whether they are offered at all (in the reactions, the « + »; those received
-- always show), how their row under the emojis opens (as last time, always, never), and their
-- colours (their own, or the person's theme). No row: offered, as last time, their own colours.
create table cybwuji_settings (
    user_id    bigint primary key references app_user (id) on delete cascade,
    enabled    boolean     not null default true,
    row_mode   varchar(8)  not null default 'last' check (row_mode in ('last', 'open', 'closed')),
    colours    varchar(8)  not null default 'theirs' check (colours in ('theirs', 'theme')),
    updated_at timestamptz not null default now()
);
