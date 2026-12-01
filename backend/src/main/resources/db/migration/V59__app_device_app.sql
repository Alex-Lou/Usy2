-- Two phone apps now (MemoChat and MemoCat): which one each Firebase token belongs to, so a
-- notification rings in the right one (see PushNotifier). The phones known so far are MemoChat.
alter table app_device add column app varchar(16) not null default 'memochat'
    check (app in ('memochat', 'memocat'));
