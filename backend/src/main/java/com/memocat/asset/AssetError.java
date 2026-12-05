package com.memocat.asset;

import com.memocat.web.ErrorCode;

/** The errors of « asset »; their words are in i18n/errors.properties, under « asset. ». */
public enum AssetError implements ErrorCode {
    AUDIO_FORMAT_UNKNOWN("asset.audioFormatUnknown"),
    AUDIO_TOO_LARGE("asset.audioTooLarge"),
    CONTENT_NOT_FOUND("asset.contentNotFound"),
    CROP_INVALID("asset.cropInvalid"),
    DOCUMENT_CONTENT_MISMATCH("asset.documentContentMismatch"),
    DOCUMENT_MACROS("asset.documentMacros"),
    DOCUMENT_PDF_CODE("asset.documentPdfCode"),
    DOCUMENT_TOO_LARGE("asset.documentTooLarge"),
    DOCUMENT_TYPE_UNSUPPORTED("asset.documentTypeUnsupported"),
    EFFECT_UNKNOWN("asset.effectUnknown"),
    FILE_UNREADABLE("asset.fileUnreadable"),
    GIF_UNREACHABLE("asset.gifUnreachable"),
    IMAGE_CONTENT_MISMATCH("asset.imageContentMismatch"),
    IMAGE_FORMAT_UNSUPPORTED("asset.imageFormatUnsupported"),
    IMAGE_TOO_LARGE("asset.imageTooLarge"),
    IMAGE_UNREADABLE("asset.imageUnreadable"),
    NOT_FOUND("asset.notFound"),
    NO_FILE("asset.noFile"),
    NO_IMAGE("asset.noImage"),
    NO_RECORDING("asset.noRecording"),
    NO_THUMBNAIL("asset.noThumbnail"),
    NO_VIDEO("asset.noVideo"),
    RECORDING_UNREADABLE("asset.recordingUnreadable"),
    STORAGE_FULL("asset.storageFull"),
    VIDEO_FORMAT_UNKNOWN("asset.videoFormatUnknown"),
    VIDEO_IS_AUDIO("asset.videoIsAudio"),
    VIDEO_TOO_LARGE("asset.videoTooLarge"),
    VIDEO_UNREADABLE("asset.videoUnreadable"),
    VOICE_FORMAT_UNKNOWN("asset.voiceFormatUnknown"),
    VOICE_TOO_LONG("asset.voiceTooLong");

    private final String key;

    AssetError(String key) {
        this.key = key;
    }

    @Override
    public String key() {
        return key;
    }
}
