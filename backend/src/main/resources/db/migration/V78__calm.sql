-- 🕊️ « Calmer le jeu », started by the guardian alone (account n°1, see chat/CalmService). While the
-- row is here, MemoChat's conversation is paused both ways: nobody writes, reacts or calls, and he
-- seems away. ask: the other one is asked whether she wants to talk calmly (« Oui, d'accord » ends
-- it; « Non, je préfère attendre » brings the question back at retry_at); without it, « … a besoin
-- d'un moment de calme. » until he reopens. Never in « Tout télécharger ».
create table calm (
    guardian_id bigint primary key references app_user (id) on delete cascade,
    ask         boolean     not null,
    retry_at    timestamptz,
    since       timestamptz not null default now()
);
