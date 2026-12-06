-- 💭 What was answered to a « je pense à toi » cloud: one of the replies offered (its key, see
-- chat/ThoughtReplies), or « own » and its few words. Null on clouds answered before (« Moi aussi »).
alter table message add column thought_reply varchar(16);
alter table message add column thought_text varchar(40);
