-- The security journal: every way in tried, from where (see auth/LoginThrottle). Kept 90 days.
-- username_key: the name typed, lower-cased, even one no account has (so unknown names lock too).
create table login_event (
    id           bigserial primary key,
    at           timestamptz  not null default now(),
    kind         varchar(24)  not null check (kind in ('LOGIN_OK', 'LOGIN_FAILED', 'UNKNOWN_USER', 'LOCKED',
                                                       'PASSWORD_CHANGED', 'PASSWORD_CHANGE_FAILED', 'LOGOUT_ALL',
                                                       'IP_BANNED')),
    username_key varchar(64),
    user_id      bigint       references app_user (id) on delete set null,
    ip           varchar(45),
    user_agent   varchar(255)
);
create index login_event_at_idx on login_event (at);
create index login_event_user_at_idx on login_event (username_key, at);
create index login_event_ip_at_idx on login_event (ip, at);

-- An address that tried too often: refused until « until », its refused tries counted.
create table ip_ban (
    ip         varchar(45) primary key,
    created_at timestamptz not null default now(),
    until      timestamptz not null,
    failures   integer     not null,
    attempts   integer     not null default 0
);
