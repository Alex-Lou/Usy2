-- MemoChat's background, each person's own (behind their conversation only, the same on all
-- their devices): a base (a photo, darkened and a little blurred; a gradient of two colours; one
-- plain colour; none: MemoChat's own) and, over it or not, faint patterns. Colours as elsewhere:
-- a hue (0 to 359) and its strength (0 to 100). No row: MemoChat's own background, no patterns.
create table message_background (
    user_id    bigint primary key references app_user (id) on delete cascade,
    kind       varchar(10) check (kind in ('photo', 'gradient', 'plain')),
    asset_id   bigint references asset (id) on delete set null,
    hue1       smallint check (hue1 between 0 and 359),
    sat1       smallint check (sat1 between 0 and 100),
    hue2       smallint check (hue2 between 0 and 359),
    sat2       smallint check (sat2 between 0 and 100),
    pattern    varchar(10) check (pattern in ('paws', 'hearts', 'stars', 'mix')),
    updated_at timestamptz not null default now(),
    check (kind is not null or pattern is not null)
);
