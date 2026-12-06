-- (✦) Each person's companion among the Cybwuji: the one that lives in their conversation (it walks,
-- sleeps, plays with the living scene). 'none' until they choose one in Options › Expression.
alter table cybwuji_settings add column companion varchar(8) not null default 'none'
    check (companion in ('none', 'miko', 'bulle', 'mochi', 'pip', 'luna', 'nuage'));
