-- MemoChat's media gallery: a sender may remove a file from their message to free space.
-- The bubble keeps a mark (« Photo supprimée »): the kinds removed, comma-separated
-- ("photo", "video", "audio", "file").
alter table message add column removed_media varchar(64);
