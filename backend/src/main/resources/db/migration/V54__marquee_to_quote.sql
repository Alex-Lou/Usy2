-- The scrolling banner ("marquee") is gone: too fast, no control. Each one
-- already placed becomes a "quote" that stays still, same text; a banner
-- spanned the whole row by default, so the quote keeps that width (w = 4) unless
-- one was set. The shared list's version moves on so an open editor holding
-- the old copy gets a 409 instead of saving a banner back.

update profile p
set widgets_json = (
        select jsonb_agg(
                   case when w.value ->> 'type' = 'marquee'
                        then jsonb_set(case when w.value ? 'w' then w.value else w.value || '{"w": 4}'::jsonb end,
                                       '{type}', '"quote"')
                        else w.value end
                   order by w.ord)
        from jsonb_array_elements(p.widgets_json) with ordinality as w(value, ord)
    )
where jsonb_typeof(p.widgets_json) = 'array'
  and exists (select 1 from jsonb_array_elements(p.widgets_json) w(value) where w.value ->> 'type' = 'marquee');

update couple_settings s
set widgets_json = (
        select jsonb_agg(
                   case when w.value ->> 'type' = 'marquee' then jsonb_set(w.value, '{type}', '"quote"') else w.value end
                   order by w.ord)
        from jsonb_array_elements(s.widgets_json) with ordinality as w(value, ord)
    ),
    widgets_version = s.widgets_version + 1
where jsonb_typeof(s.widgets_json) = 'array'
  and exists (select 1 from jsonb_array_elements(s.widgets_json) w(value) where w.value ->> 'type' = 'marquee');
