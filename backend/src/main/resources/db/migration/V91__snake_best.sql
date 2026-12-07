-- 🐍 Each one's best at Snake (one row per person, none: never played since): so each can see the
-- other's on the Jeux page. Only ever raised.
create table snake_best (
    user_id    bigint primary key references app_user (id) on delete cascade,
    best       integer     not null check (best between 0 and 100000),
    updated_at timestamptz not null default now()
);
