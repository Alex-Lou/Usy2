-- More patterns, the same list in both apps (MemoCat's style for both, MemoChat's own background):
-- shells, a duck's and a hen's feet, feathers, fish bones, starfish, leaves; and MemoChat gets
-- moons, flowers and clouds too. And MemoCat's material for both: how thick and warm its cards,
-- buttons and tags are (cushion, pebble, sewn; null: glass, as before).
alter table message_background drop constraint if exists message_background_pattern_check;
alter table message_background add constraint message_background_pattern_check
    check (pattern in ('paws', 'hearts', 'stars', 'mix', 'moons', 'flowers', 'clouds',
                       'shells', 'duckfeet', 'henfeet', 'feathers', 'fishbones', 'starfish', 'leaves'));
alter table couple_style drop constraint if exists couple_style_pattern_check;
alter table couple_style add constraint couple_style_pattern_check
    check (pattern in ('paws', 'hearts', 'stars', 'mix', 'moons', 'flowers', 'clouds',
                       'shells', 'duckfeet', 'henfeet', 'feathers', 'fishbones', 'starfish', 'leaves'));
alter table couple_style add column material varchar(10) check (material in ('cushion', 'pebble', 'sewn'));
