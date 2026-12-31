package com.memocat.news.dto;

/**
 * 🎁 What « Donner mes sites » did: to whom ({@code to}, their name), how many of my sites and
 * accounts were added to theirs, and how many accounts did not fit (they already follow the most).
 */
public record NewsGiftDto(String to, int sources, int follows, int notFitting) {
}
