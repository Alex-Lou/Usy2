-- A comment its author changed afterwards: when (null: never), shown as « modifié ».
alter table comment add column edited_at timestamptz;
