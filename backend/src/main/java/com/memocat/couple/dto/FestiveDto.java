package com.memocat.couple.dto;

/** 🎄 The Christmas look (see FestiveLook): on or off, and its touches. */
public record FestiveDto(boolean christmas, boolean snow, boolean lights, boolean colors) {

    public static final FestiveDto OFF = new FestiveDto(false, true, true, true);
}
