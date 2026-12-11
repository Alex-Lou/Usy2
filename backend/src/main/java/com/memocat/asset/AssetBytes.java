package com.memocat.asset;

import org.springframework.core.io.AbstractResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Optional;

/**
 * A stored file's bytes (asset_content.bytes), read and written a piece at a time, never whole in
 * memory: a 100 MB video read whole, once per view (and again for each retry of a slow view), used
 * to take the app past its memory and restart it. Reads ask PostgreSQL for one {@link #CHUNK} at a
 * time (substring), each on its own short query: a slow download on 4G holds no connection between
 * pieces. A write hands the upload's stream to the driver, which sends it as it reads it.
 */
@Component
public class AssetBytes {

    /** One piece read from the database at a time. */
    static final int CHUNK = 1024 * 1024;

    private final JdbcTemplate jdbc;

    public AssetBytes(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** The stored size of the file, or empty when it has no content. */
    public Optional<Long> length(long assetId) {
        return jdbc.query("select octet_length(bytes) from asset_content where asset_id = ?",
                rs -> rs.next() ? Optional.of(rs.getLong(1)) : Optional.<Long>empty(), assetId);
    }

    /**
     * Stores the content of a new asset (its row already inserted, in the same transaction) from a
     * stream of {@code length} bytes, without holding it in memory.
     */
    public void insert(long assetId, InputStream content, long length) {
        if (length > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("file too large: " + length);
        }
        jdbc.update("insert into asset_content (asset_id, bytes) values (?, ?)", ps -> {
            ps.setLong(1, assetId);
            ps.setBinaryStream(2, content, (int) length);
        });
    }

    /** Bytes [from, from + count) of the file (fewer at its end; none when it is gone). */
    byte[] piece(long assetId, long from, int count) {
        // (positions as int: PostgreSQL has no substring(bytea, bigint, …); a file is 100 MB at most)
        byte[] bytes = jdbc.query("select substring(bytes from ? for ?) from asset_content where asset_id = ?",
                rs -> rs.next() ? rs.getBytes(1) : null, Math.toIntExact(from + 1), count, assetId);
        return bytes == null ? new byte[0] : bytes;
    }

    /** Copies the whole file to {@code out}, a piece at a time. @return false when it has no content */
    public boolean copyTo(long assetId, OutputStream out) throws IOException {
        Optional<Long> length = length(assetId);
        if (length.isEmpty()) {
            return false;
        }
        try (InputStream in = new PieceStream(assetId, length.get())) {
            in.transferTo(out);
        }
        return true;
    }

    /** The file as a resource for a response body: its size known (and ranges), its bytes read as sent. */
    public AbstractResource resource(long assetId, long length) {
        return new AbstractResource() {
            @Override
            public InputStream getInputStream() {
                return new PieceStream(assetId, length);
            }

            @Override
            public long contentLength() {
                return length;
            }

            @Override
            public boolean exists() {
                return true;
            }

            @Override
            public String getDescription() {
                return "stored file " + assetId;
            }
        };
    }

    /** Reads the file piece by piece; skip() moves on without reading (a range asked by the client). */
    private final class PieceStream extends InputStream {
        private final long assetId;
        private final long length;
        private long position;
        private byte[] buffer = new byte[0];
        private int index;

        PieceStream(long assetId, long length) {
            this.assetId = assetId;
            this.length = length;
        }

        private boolean fill() {
            if (index < buffer.length) {
                return true;
            }
            if (position >= length) {
                return false;
            }
            buffer = piece(assetId, position, (int) Math.min(CHUNK, length - position));
            index = 0;
            if (buffer.length == 0) {
                position = length; // deleted meanwhile: the file ends here
                return false;
            }
            position += buffer.length;
            return true;
        }

        @Override
        public int read() {
            return fill() ? buffer[index++] & 0xFF : -1;
        }

        @Override
        public int read(byte[] b, int off, int len) {
            if (len == 0) {
                return 0;
            }
            if (!fill()) {
                return -1;
            }
            int n = Math.min(len, buffer.length - index);
            System.arraycopy(buffer, index, b, off, n);
            index += n;
            return n;
        }

        @Override
        public long skip(long n) {
            if (n <= 0) {
                return 0;
            }
            long inBuffer = Math.min(n, buffer.length - index);
            index += (int) inBuffer;
            long rest = Math.min(n - inBuffer, length - position);
            position += rest;
            return inBuffer + rest;
        }
    }
}
