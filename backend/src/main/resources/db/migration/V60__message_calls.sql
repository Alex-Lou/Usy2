-- Voice and video calls (MemoChat): each call is a message of kind 'call', so it keeps its
-- place in the conversation (« Appel vocal · 4 min », « Appel manqué »). answered_at (already
-- there for « moi aussi ») is when it was picked up.
alter table message add column call_video boolean;
alter table message add column call_state varchar(12)
    check (call_state in ('ringing', 'ongoing', 'ended', 'missed', 'declined'));
alter table message add column call_ended_at timestamptz;

-- The calls still ringing or going on (a handful at most), looked at every few seconds.
create index idx_message_active_call on message (call_state) where call_state in ('ringing', 'ongoing');
