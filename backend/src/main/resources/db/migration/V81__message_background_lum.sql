-- How dark or light a gradient or plain-colour background is, of its own (Options › Fond, under the
-- wheel): 0 the darkest, 100 the lightest; null (or 50): as MemoChat's clarity draws it.
alter table message_background add column lum smallint check (lum between 0 and 100);
