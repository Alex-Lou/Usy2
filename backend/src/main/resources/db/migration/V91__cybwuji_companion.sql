-- (✦) Each person's companion among the Cybwuji: its faces are their reactions (the row under the
-- emojis). Miko until they choose another one in Options › Expression.
alter table cybwuji_settings add column companion varchar(8) not null default 'miko'
    check (companion in ('miko', 'bulle', 'mochi', 'pip', 'luna', 'nuage'));
