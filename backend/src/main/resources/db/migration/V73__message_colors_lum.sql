-- MemoChat's clarity, each person's own, with their colours: 0 (the deepest night) to 100 (the
-- brightest light); under 50 dark, from 50 light. Empty: 25, MemoChat's own dark.
alter table message_colors add column lum smallint check (lum between 0 and 100);
