-- (◕ᴗ◕) The workshop v2: more ways of living to choose ('' is « Cligne » of before, 'auto' read from
-- what it shows), its own way out of the screen (null: the one that goes with how it lives, 'none':
-- none), and the rainbow (its colour turning instead of one hue).
alter table kaomoji_ours drop constraint kaomoji_ours_life_check;
alter table kaomoji_ours add constraint kaomoji_ours_life_check check (life in ('', 'auto', 'blink', 'wink', 'bounce', 'sway', 'dance',
    'beat', 'float', 'tremble', 'spin', 'hop', 'run', 'wave', 'cry', 'sparkle', 'sleep', 'blush', 'chew', 'laugh', 'hug', 'kiss', 'melt',
    'flex', 'think', 'peek'));
alter table kaomoji_ours add column exit_way varchar(12) check (exit_way is null or exit_way in ('none', 'draw', 'traverse', 'flip', 'kiss',
    'hug', 'hearts', 'night', 'disco', 'rain', 'shake', 'confetti', 'peek', 'hello', 'wand', 'paws', 'fall', 'bow', 'flex', 'jolt', 'munch',
    'fly', 'think'));
alter table kaomoji_ours add column rainbow boolean not null default false;
