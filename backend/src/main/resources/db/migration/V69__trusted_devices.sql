-- Trusted devices (auth/Devices): on an unknown device the right password is not enough any more;
-- one of the account's trusted devices (or the guardian, account n°1) must say yes, by touching the
-- number shown on the new device. A device keeps a random key (its own, or one given by the server);
-- only its SHA-256 is stored here, once per account (a browser both of us use can be trusted twice).
create table trusted_device (
    id           bigserial primary key,
    user_id      bigint       not null references app_user (id) on delete cascade,
    secret_hash  varchar(64)  not null,
    label        varchar(120) not null,
    created_at   timestamptz  not null default now(),
    last_seen_at timestamptz  not null default now(),
    unique (user_id, secret_hash)
);

-- A new device waiting for a yes (10 minutes). Its key becomes trusted once approved; the new
-- device then picks up its connection once (CLAIMED). Asking again with the same key replaces it.
create table device_request (
    id          bigserial primary key,
    user_id     bigint       not null references app_user (id) on delete cascade,
    secret_hash varchar(64)  not null unique,
    label       varchar(120) not null,
    ip          varchar(45),
    user_agent  varchar(255),
    code        integer      not null,
    choices     varchar(16)  not null,
    status      varchar(16)  not null check (status in ('PENDING', 'APPROVED', 'CLAIMED', 'REFUSED')),
    created_at  timestamptz  not null default now(),
    expires_at  timestamptz  not null,
    decided_at  timestamptz,
    decided_by  bigint       references app_user (id) on delete set null
);
create index device_request_user_status_idx on device_request (user_id, status);
create index device_request_created_idx on device_request (created_at);

-- A device's notifications go with it: removing the device removes them (a stolen phone gets no
-- more previews). Empty for registrations made before this.
alter table push_subscription add column trusted_device_id bigint references trusted_device (id) on delete cascade;
alter table app_device add column trusted_device_id bigint references trusted_device (id) on delete cascade;

alter table login_event drop constraint if exists login_event_kind_check;
alter table login_event add constraint login_event_kind_check
    check (kind in ('LOGIN_OK', 'LOGIN_FAILED', 'UNKNOWN_USER', 'LOCKED', 'PASSWORD_CHANGED',
                    'PASSWORD_CHANGE_FAILED', 'LOGOUT_ALL', 'IP_BANNED', 'TRAP',
                    'DEVICE_PENDING', 'DEVICE_APPROVED', 'DEVICE_REFUSED', 'DEVICE_REMOVED', 'DEVICE_ADOPTED'));
