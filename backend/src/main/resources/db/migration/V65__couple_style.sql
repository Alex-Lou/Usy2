-- MemoCat's look, for both (Notre profil › Réglages communs › Style de MemoCat; each person's
-- « Mes couleurs » still win on their screens). Its colours, as « Mes couleurs »: how many count
-- (1 to 3) and three hues (0 to 359) with their strength (0 to 100), the accent, the tint of the
-- background and cards, the glint. Its background, as MemoChat's: a base (a photo; a gradient of
-- two colours; one plain colour; none) and, over it or not, faint patterns.
-- One row (id 1), all null: MemoCat's own look. No row yet: the old shared accent and background
-- are offered instead (see CoupleStyleService).
create table couple_style (
    id          smallint primary key check (id = 1),
    colors      smallint check (colors between 1 and 3),
    accent_hue  smallint check (accent_hue between 0 and 359),
    accent_sat  smallint check (accent_sat between 0 and 100),
    tint_hue    smallint check (tint_hue between 0 and 359),
    tint_sat    smallint check (tint_sat between 0 and 100),
    glint_hue   smallint check (glint_hue between 0 and 359),
    glint_sat   smallint check (glint_sat between 0 and 100),
    bg_kind     varchar(10) check (bg_kind in ('photo', 'gradient', 'plain')),
    bg_asset_id bigint references asset (id) on delete set null,
    bg_hue1     smallint check (bg_hue1 between 0 and 359),
    bg_sat1     smallint check (bg_sat1 between 0 and 100),
    bg_hue2     smallint check (bg_hue2 between 0 and 359),
    bg_sat2     smallint check (bg_sat2 between 0 and 100),
    pattern     varchar(10) check (pattern in ('paws', 'hearts', 'stars', 'mix', 'moons', 'flowers', 'clouds')),
    updated_at  timestamptz not null default now(),
    check (colors is null or (accent_hue is not null and accent_sat is not null and tint_hue is not null
        and tint_sat is not null and glint_hue is not null and glint_sat is not null))
);
