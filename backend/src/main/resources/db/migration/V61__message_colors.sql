-- MemoChat's colours, each person's own (their screens only, the same on all their devices):
-- how many of them count (1 to 3), then three hues (0 to 359) with their strength (0: grey,
-- 100: full): the stone (buttons), the glass (bubbles, fields, screen), the glow inside the glass.
-- No row: the emerald.
create table message_colors (
    user_id    bigint primary key references app_user (id) on delete cascade,
    colors     smallint not null check (colors between 1 and 3),
    stone_hue  smallint not null check (stone_hue between 0 and 359),
    stone_sat  smallint not null check (stone_sat between 0 and 100),
    glass_hue  smallint not null check (glass_hue between 0 and 359),
    glass_sat  smallint not null check (glass_sat between 0 and 100),
    glow_hue   smallint not null check (glow_hue between 0 and 359),
    glow_sat   smallint not null check (glow_sat between 0 and 100),
    updated_at timestamptz not null default now()
);
