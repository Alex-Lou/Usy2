-- ⏱ The app's freezes (over 200 ms on the phone), to see what really lags on each phone: when, on
-- which screen (its path, never what is in it), how long, the phone in battery saving or not.
-- Kept 14 days. Read in WuOS's console alone (account n°1).
create table lag (
    id      bigserial primary key,
    user_id bigint      not null references app_user (id) on delete cascade,
    at      timestamptz not null,
    app     varchar(20) not null,
    screen  varchar(60) not null,
    ms      integer     not null check (ms between 200 and 60000),
    lite    boolean     not null
);
create index lag_at on lag (at);
create index lag_user_at on lag (user_id, at);
