-- The thorny maze (see auth/IpBans and web/Thorns): traps, and bans that grow for repeat offenders.
alter table login_event add column detail varchar(120);
alter table login_event drop constraint if exists login_event_kind_check;
alter table login_event add constraint login_event_kind_check
    check (kind in ('LOGIN_OK', 'LOGIN_FAILED', 'UNKNOWN_USER', 'LOCKED', 'PASSWORD_CHANGED',
                    'PASSWORD_CHANGE_FAILED', 'LOGOUT_ALL', 'IP_BANNED', 'TRAP'));

-- Why, and how many times this address was banned (1 day, then 7, then 30).
alter table ip_ban add column reason varchar(120);
alter table ip_ban add column strikes integer not null default 1;
