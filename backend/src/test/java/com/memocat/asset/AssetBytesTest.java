package com.memocat.asset;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

class AssetBytesTest {

    /** A stored file of {@code size} bytes, read from memory instead of the database; counts the pieces asked. */
    private static final class InMemory extends AssetBytes {
        final byte[] file;
        int pieces;
        boolean gone;

        InMemory(int size) {
            super(null);
            file = new byte[size];
            for (int i = 0; i < size; i++) {
                file[i] = (byte) (i * 31);
            }
        }

        @Override
        public Optional<Long> length(long assetId) {
            return gone ? Optional.empty() : Optional.of((long) file.length);
        }

        @Override
        byte[] piece(long assetId, long from, int count) {
            pieces++;
            if (gone || from >= file.length) {
                return new byte[0];
            }
            return Arrays.copyOfRange(file, (int) from, (int) Math.min(file.length, from + count));
        }
    }

    @Test
    void aFileIsCopiedWholeOnePieceAtATime() throws Exception {
        InMemory stored = new InMemory(AssetBytes.CHUNK * 2 + 123);
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        assertThat(stored.copyTo(1L, out)).isTrue();

        assertThat(out.toByteArray()).isEqualTo(stored.file);
        assertThat(stored.pieces).isEqualTo(3);
    }

    @Test
    void aRangeSkipsWithoutReadingWhatComesBefore() throws Exception {
        InMemory stored = new InMemory(AssetBytes.CHUNK * 3);
        long from = AssetBytes.CHUNK * 2L + 10;

        try (InputStream in = stored.resource(1L, stored.file.length).getInputStream()) {
            assertThat(in.skip(from)).isEqualTo(from);
            byte[] read = in.readNBytes(5);
            assertThat(read).isEqualTo(Arrays.copyOfRange(stored.file, (int) from, (int) from + 5));
        }
        assertThat(stored.pieces).isEqualTo(1);
    }

    @Test
    void theResourceKnowsItsSizeWithoutReading() throws Exception {
        InMemory stored = new InMemory(10);

        assertThat(stored.resource(1L, 10).contentLength()).isEqualTo(10);
        assertThat(stored.pieces).isZero();
    }

    @Test
    void aFileDeletedWhileItIsSentEndsThereInsteadOfHanging() throws Exception {
        InMemory stored = new InMemory(AssetBytes.CHUNK * 2);
        try (InputStream in = stored.resource(1L, stored.file.length).getInputStream()) {
            assertThat(in.readNBytes(AssetBytes.CHUNK)).hasSize(AssetBytes.CHUNK);
            stored.gone = true;
            assertThat(in.read()).isEqualTo(-1);
        }
    }

    @Test
    void aFileWithNoContentIsNotCopied() throws Exception {
        InMemory stored = new InMemory(10);
        stored.gone = true;

        assertThat(stored.copyTo(1L, new ByteArrayOutputStream())).isFalse();
    }
}
