-- A login of one of our accounts stopped at the door, before its password (see auth/Thorns,
-- auth/IpBans#held): written down too, so the console shows it. Only the list of kinds changes.
alter table login_event drop constraint if exists login_event_kind_check;
alter table login_event add constraint login_event_kind_check
    check (kind in ('LOGIN_OK', 'LOGIN_FAILED', 'UNKNOWN_USER', 'LOCKED', 'PASSWORD_CHANGED',
                    'PASSWORD_CHANGE_FAILED', 'LOGOUT_ALL', 'IP_BANNED', 'TRAP',
                    'DEVICE_PENDING', 'DEVICE_APPROVED', 'DEVICE_REFUSED', 'DEVICE_REMOVED', 'DEVICE_ADOPTED',
                    'HONEYTOKEN', 'LOGIN_HELD'));
