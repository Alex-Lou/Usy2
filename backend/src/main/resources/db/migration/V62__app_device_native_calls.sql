-- MemoChat versions that show an incoming call themselves (ringing, « Répondre » / « Refuser », full
-- screen when locked): the server sends them the call as data, the older ones a plain notification.
alter table app_device
    add column native_calls boolean not null default false;
