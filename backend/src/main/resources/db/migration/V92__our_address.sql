-- 🏠 Our addresses: one of our devices, already connected, was seen there (a VPN's exit, a new
-- network). Ours for 30 days after it was last seen: never banned there, never shut at the firewall.
-- Kept a month at most (forgotten after), the address alone: nothing about who.
create table our_address (
    ip        varchar(45) primary key,
    last_seen timestamptz not null
);
create index our_address_last_seen on our_address (last_seen);
