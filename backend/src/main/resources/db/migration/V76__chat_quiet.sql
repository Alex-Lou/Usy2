-- 🔕 MemoChat's sourdine, for the guardian alone (account n°1, see chat/ChatQuietService): a row
-- while it is on, none while it is off (the default). On, the conversation (messages, their
-- reactions, « je pense à toi ») notifies him nowhere, on none of his devices; calls still ring.
create table chat_quiet (
    user_id bigint primary key references app_user (id) on delete cascade,
    since   timestamptz not null default now()
);
