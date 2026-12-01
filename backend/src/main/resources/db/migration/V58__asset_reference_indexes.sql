-- Finding where a file is used (MemoChat's media gallery: « is it used anywhere else? »),
-- and erasing it (Postgres then checks every table pointing to it): one index per such
-- column, instead of reading the whole table each time. The optional ones only index rows
-- that have a file. (post_photo and hidden_note have theirs already; app_user, profile and
-- couple_settings hold a row or two each: nothing to gain.)
create index idx_message_attachment_asset on message (attachment_asset_id) where attachment_asset_id is not null;
create index idx_message_extra_attachment_asset on message_extra_attachment (asset_id);
create index idx_post_image_asset on post (image_asset_id) where image_asset_id is not null;
create index idx_comment_image_asset on comment (image_asset_id) where image_asset_id is not null;
create index idx_photo_asset on photo (asset_id);
create index idx_photo_challenge_entry_asset on photo_challenge_entry (asset_id);
