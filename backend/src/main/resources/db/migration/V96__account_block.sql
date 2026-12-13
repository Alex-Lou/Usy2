-- 🔒 Réglages › Comptes (account n°1 alone): an account blocked (null: open), and whether for good
-- (then it can no longer be unblocked from the app). Nothing else of the account changes: its data stays.
alter table app_user add column blocked_at timestamptz;
alter table app_user add column blocked_for_good boolean not null default false;
