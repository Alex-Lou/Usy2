-- MemoChat versions that show messages themselves (for WuOS's bands, see docs/bandes-wuos.md): the
-- server sends them the message as data, the older ones a notification Android shows.
alter table app_device
    add column native_messages boolean not null default false;
