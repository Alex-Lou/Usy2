-- The maze, reinforced (see auth/Thorns, auth/Honeytokens, guard/AbuseReports): a fake credential
-- used is its own event, and a ban remembers when it was reported to AbuseIPDB (null: not reported).
alter table login_event drop constraint if exists login_event_kind_check;
alter table login_event add constraint login_event_kind_check
    check (kind in ('LOGIN_OK', 'LOGIN_FAILED', 'UNKNOWN_USER', 'LOCKED', 'PASSWORD_CHANGED',
                    'PASSWORD_CHANGE_FAILED', 'LOGOUT_ALL', 'IP_BANNED', 'TRAP',
                    'DEVICE_PENDING', 'DEVICE_APPROVED', 'DEVICE_REFUSED', 'DEVICE_REMOVED', 'DEVICE_ADOPTED',
                    'HONEYTOKEN'));

alter table ip_ban add column reported_at timestamp with time zone;
