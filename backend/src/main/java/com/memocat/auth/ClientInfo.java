package com.memocat.auth;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Who knocks: the address (the real one, behind Caddy: server.forward-headers-strategy) and the
 * browser or app it says it is, cut short.
 */
public record ClientInfo(String ip, String userAgent) {

    static final int MAX_USER_AGENT = 255;

    public static ClientInfo from(HttpServletRequest request) {
        String agent = request.getHeader("User-Agent");
        if (agent != null && agent.length() > MAX_USER_AGENT) {
            agent = agent.substring(0, MAX_USER_AGENT);
        }
        return new ClientInfo(request.getRemoteAddr(), agent);
    }
}
