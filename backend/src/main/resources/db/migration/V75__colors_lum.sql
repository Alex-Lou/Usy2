-- MemoCat's colours, a little darker or lighter (Mes couleurs, and Style de MemoCat for both: the
-- bar under the palettes): 0 (the darkest) to 100 (the lightest); empty, 50: as they always were.
-- Only the colours move (accent, glint); the background stays dark.
alter table app_colors add column lum smallint check (lum between 0 and 100);
alter table couple_style add column lum smallint check (lum between 0 and 100);
