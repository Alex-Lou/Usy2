-- MemoCat's colours, each person's own (their screens only, the same on all their devices; they
-- win over the shared accent of « Réglages communs »): how many count (1 to 3), then three hues
-- (0 to 359) with their strength (0: grey, 100: full): the accent (title, buttons, links), the
-- tint of the background and cards, the glint (the title's gradient, badges).
-- No row: the app's own look (or the shared accent).
create table app_colors (
    user_id    bigint primary key references app_user (id) on delete cascade,
    colors     smallint not null check (colors between 1 and 3),
    accent_hue smallint not null check (accent_hue between 0 and 359),
    accent_sat smallint not null check (accent_sat between 0 and 100),
    tint_hue   smallint not null check (tint_hue between 0 and 359),
    tint_sat   smallint not null check (tint_sat between 0 and 100),
    glint_hue  smallint not null check (glint_hue between 0 and 359),
    glint_sat  smallint not null check (glint_sat between 0 and 100),
    updated_at timestamptz not null default now()
);
