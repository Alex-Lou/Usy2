-- (⚗) A frozen sticker copy is « used » once its maker puts its code in a message or a reaction
-- (mojilab/MojilabSentService.requireOwn). Copies never used are purged after 7 days, at most 200 waiting
-- per account. Those already there are counted as used: none of them is purged.
alter table mojilab_sent add column used_at timestamptz;
update mojilab_sent set used_at = created_at;
create index mojilab_sent_waiting on mojilab_sent (sender_id, created_at) where used_at is null;
