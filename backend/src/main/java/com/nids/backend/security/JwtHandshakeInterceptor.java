package com.nids.backend.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import java.util.Map;

/**
 * Authenticates the WebSocket handshake using the same HttpOnly {@code jwt}
 * cookie as the REST API (the SockJS handshake is a normal same-origin HTTP
 * request, so the browser sends the cookie). On success the username is stashed
 * in the session attributes for {@link UserHandshakeHandler} to turn into a
 * Principal. Handshakes without a valid token are rejected outright.
 */
@Component
public class JwtHandshakeInterceptor implements HandshakeInterceptor {

    /** Session-attribute key holding the authenticated username. */
    public static final String USERNAME_ATTR = "wsUsername";

    private final JwtTokenProvider jwtTokenProvider;

    public JwtHandshakeInterceptor(JwtTokenProvider jwtTokenProvider) {
        this.jwtTokenProvider = jwtTokenProvider;
    }

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                   WebSocketHandler wsHandler, Map<String, Object> attributes) {
        if (request instanceof ServletServerHttpRequest servletRequest) {
            HttpServletRequest req = servletRequest.getServletRequest();
            Cookie[] cookies = req.getCookies();
            if (cookies != null) {
                for (Cookie cookie : cookies) {
                    if ("jwt".equals(cookie.getName()) && jwtTokenProvider.validateToken(cookie.getValue())) {
                        attributes.put(USERNAME_ATTR, jwtTokenProvider.getUsernameFromJWT(cookie.getValue()));
                        return true;
                    }
                }
            }
        }
        // No valid token — refuse the WebSocket upgrade.
        response.setStatusCode(HttpStatus.UNAUTHORIZED);
        return false;
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
                               WebSocketHandler wsHandler, Exception exception) {
        // no-op
    }
}
