-- « Moi aussi » on a « … pense à toi 💭 » cloud: when the other one answered
-- it (null until then). The cloud then reads « … pense à toi · toi aussi 💞 ».
alter table message add column answered_at timestamptz;
