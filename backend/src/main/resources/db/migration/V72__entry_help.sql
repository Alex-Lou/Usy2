-- Helping Anya in (see auth/Devices): a request can now come from a device already trusted, stopped
-- for a reason (an address banned by a robot, a locked account, a password refused twice): « reason »
-- says which (null: a new device, as before). The journal gets its own kind for it, HELP_ASKED.
alter table device_request add column reason varchar(80);

alter table login_event drop constraint if exists login_event_kind_check;
alter table login_event add constraint login_event_kind_check
    check (kind in ('LOGIN_OK', 'LOGIN_FAILED', 'UNKNOWN_USER', 'LOCKED', 'PASSWORD_CHANGED',
                    'PASSWORD_CHANGE_FAILED', 'LOGOUT_ALL', 'IP_BANNED', 'TRAP',
                    'DEVICE_PENDING', 'DEVICE_APPROVED', 'DEVICE_REFUSED', 'DEVICE_REMOVED', 'DEVICE_ADOPTED',
                    'HONEYTOKEN', 'LOGIN_HELD', 'HELP_ASKED'));
