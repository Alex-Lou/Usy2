-- (✦) The companion (Pip) for each of us now, switched on by each in MemoChat › Options › Expression.
-- A choice the other account made back when it was account n°1's alone was never shown: put back to
-- none, so Pip comes to it only once it is switched on. Account n°1's own choice, and every other
-- setting, stay as they are.
update cybwuji_settings set companion = 'none'
 where companion <> 'none'
   and user_id <> (select min(id) from app_user);
