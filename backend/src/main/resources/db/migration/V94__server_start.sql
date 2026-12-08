-- 🩺 Each start of the server (a deployment, or a restart after a crash): to see whether it restarts
-- by itself (Réglages › Lenteurs, account n°1 alone). Kept 30 days.
create table server_start (
    id bigserial primary key,
    at timestamptz not null
);
create index server_start_at on server_start (at);
