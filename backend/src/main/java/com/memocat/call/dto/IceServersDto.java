package com.memocat.call.dto;

import java.util.List;

/** Where the phones may meet when a direct path is blocked (RTCConfiguration.iceServers). */
public record IceServersDto(List<IceServer> iceServers) {

    public record IceServer(List<String> urls, String username, String credential) {
    }
}
