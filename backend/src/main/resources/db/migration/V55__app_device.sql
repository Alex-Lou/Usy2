-- MemoChat, the Android app: one row per installed app, with the token Firebase
-- Cloud Messaging handed out to it (unique per install; it changes on reinstall).
create table app_device (
    id         bigint generated always as identity primary key,
    user_id    bigint        not null references app_user (id) on delete cascade,
    fcm_token  varchar(1024) not null unique,
    created_at timestamptz   not null default now()
);

create index idx_app_device_user on app_device (user_id);
