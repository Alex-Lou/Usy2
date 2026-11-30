-- The author can hide the picture of the link preview under their post (the card stays).
alter table post add column link_image_hidden boolean not null default false;
