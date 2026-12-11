package com.memocat.chat;

import com.memocat.asset.AssetBytes;
import com.memocat.chat.dto.MediaItemDto;
import com.memocat.chat.dto.MediaSummaryDto;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.io.IOException;
import java.io.OutputStream;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * The SQL of the media gallery: every file sent in the conversation (the first one of
 * each message and the extras sent with it), and whether a file is used anywhere else.
 */
@Repository
public class ChatMediaQueries {

    /** The files of the conversation: one row per (message, file). */
    private static final String FILES = """
            select m.id as message_id, m.sender_id, m.created_at, m.attachment_asset_id as asset_id, 0 as position
              from message m where m.attachment_asset_id is not null and m.deleted_at is null
            union all
            select x.message_id, m.sender_id, m.created_at, x.asset_id, x.position
              from message_extra_attachment x join message m on m.id = x.message_id
             where m.deleted_at is null
            """;

    /** Photos and videos (a grid), audio, everything else (lists). */
    public enum Kind {
        VISUAL("(a.content_type like 'image/%' or a.content_type like 'video/%')"),
        AUDIO("a.content_type like 'audio/%'"),
        FILE("not (a.content_type like 'image/%' or a.content_type like 'video/%' or a.content_type like 'audio/%')");

        final String where;

        Kind(String where) {
            this.where = where;
        }
    }

    /** Which message holds which file, and who sent it. */
    public record Holding(long assetId, long messageId, long senderId, String contentType) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public ChatMediaQueries(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** A page of one kind: the most recent first, or the heaviest first. */
    public List<MediaItemDto> page(Kind kind, boolean heaviestFirst, int offset, int limit, long myId) {
        String order = heaviestFirst ? "a.size_bytes desc, f.created_at desc, f.position" : "f.created_at desc, f.position";
        String sql = "select f.*, a.content_type, a.original_filename, a.size_bytes, a.width, a.height"
                + " from (" + FILES + ") f join asset a on a.id = f.asset_id"
                + " where " + kind.where + " order by " + order + " limit :limit offset :offset";
        return jdbc.query(sql, new MapSqlParameterSource("limit", limit).addValue("offset", offset),
                (rs, i) -> new MediaItemDto(rs.getLong("asset_id"), rs.getLong("message_id"),
                        rs.getString("content_type"), rs.getString("original_filename"), rs.getLong("size_bytes"),
                        nullableInt(rs, "width"), nullableInt(rs, "height"),
                        rs.getTimestamp("created_at").toInstant(), rs.getLong("sender_id") == myId));
    }

    /** Count and total size of each kind. */
    public MediaSummaryDto summary() {
        return new MediaSummaryDto(total(Kind.VISUAL), total(Kind.AUDIO), total(Kind.FILE));
    }

    private MediaSummaryDto.KindTotal total(Kind kind) {
        String sql = "select count(*) as n, coalesce(sum(a.size_bytes), 0) as bytes"
                + " from (" + FILES + ") f join asset a on a.id = f.asset_id where " + kind.where;
        return jdbc.queryForObject(sql, new MapSqlParameterSource(),
                (rs, i) -> new MediaSummaryDto.KindTotal(rs.getLong("n"), rs.getLong("bytes")));
    }

    /** The messages holding these files (none: not files of the conversation). */
    public List<Holding> holdings(Collection<Long> assetIds) {
        String sql = "select f.asset_id, f.message_id, f.sender_id, a.content_type"
                + " from (" + FILES + ") f join asset a on a.id = f.asset_id where f.asset_id in (:ids)";
        return jdbc.query(sql, new MapSqlParameterSource("ids", assetIds),
                (rs, i) -> new Holding(rs.getLong("asset_id"), rs.getLong("message_id"), rs.getLong("sender_id"),
                        rs.getString("content_type")));
    }

    /**
     * Whether this file is still used: by a message, or anywhere else in MemoCat (a post, an
     * album, a comment, a hidden note, a profile, a background…, including the settings kept
     * as JSON, where any number equal to its id counts: when in doubt, the file is kept).
     */
    public boolean usedAnywhere(long assetId) {
        String sql = """
                select exists (select 1 from message where attachment_asset_id = :id)
                    or exists (select 1 from message_extra_attachment where asset_id = :id)
                    or exists (select 1 from post where image_asset_id = :id)
                    or exists (select 1 from post_photo where asset_id = :id)
                    or exists (select 1 from photo where asset_id = :id)
                    or exists (select 1 from comment where image_asset_id = :id)
                    or exists (select 1 from photo_challenge_entry where asset_id = :id)
                    or exists (select 1 from hidden_note where asset_id = :id)
                    or exists (select 1 from sandbox_message where asset_id = :id)
                    or exists (select 1 from app_user where avatar_asset_id = :id)
                    or exists (select 1 from profile where banner_asset_id = :id or cover_asset_id = :id
                               or jsonb_path_exists(coalesce(theme_json, '{}'), '$.** ? (@ == $id)', jsonb_build_object('id', :id))
                               or jsonb_path_exists(coalesce(widgets_json, '{}'), '$.** ? (@ == $id)', jsonb_build_object('id', :id)))
                    or exists (select 1 from couple_settings where background_asset_id = :id
                               or jsonb_path_exists(coalesce(nous_theme_json, '{}'), '$.** ? (@ == $id)', jsonb_build_object('id', :id))
                               or jsonb_path_exists(coalesce(widgets_json, '{}'), '$.** ? (@ == $id)', jsonb_build_object('id', :id)))
                """;
        return Boolean.TRUE.equals(jdbc.queryForObject(sql, new MapSqlParameterSource("id", assetId), Boolean.class));
    }

    /** A stored file: its name and date; its bytes are copied a piece at a time (see {@link #copyBytes}). */
    public record StoredFile(String filename, Instant createdAt) {
    }

    public Optional<StoredFile> file(long assetId) {
        return jdbc.query("select a.original_filename, a.created_at from asset a"
                        + " join asset_content c on c.asset_id = a.id where a.id = :id",
                new MapSqlParameterSource("id", assetId),
                rs -> rs.next() ? Optional.of(new StoredFile(rs.getString(1), rs.getTimestamp(2).toInstant()))
                        : Optional.<StoredFile>empty());
    }

    /** Copies a stored file's bytes to {@code out}, never whole in memory (a 100 MB video). */
    public void copyBytes(long assetId, OutputStream out) throws IOException {
        new AssetBytes(jdbc.getJdbcTemplate()).copyTo(assetId, out);
    }

    private static Integer nullableInt(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }
}
