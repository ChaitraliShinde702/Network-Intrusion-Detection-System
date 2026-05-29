package com.nids.backend.security;

import org.springframework.http.server.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.support.DefaultHandshakeHandler;

import java.security.Principal;
import java.util.Map;

/**
 * Associates each WebSocket session with the user authenticated during the
 * handshake (see {@link JwtHandshakeInterceptor}). The returned Principal is
 * available on every inbound STOMP frame via {@code accessor.getUser()}.
 */
@Component
public class UserHandshakeHandler extends DefaultHandshakeHandler {

    @Override
    protected Principal determineUser(ServerHttpRequest request, WebSocketHandler wsHandler,
                                      Map<String, Object> attributes) {
        Object username = attributes.get(JwtHandshakeInterceptor.USERNAME_ATTR);
        if (username instanceof String name && !name.isBlank()) {
            return new StompPrincipal(name);
        }
        return super.determineUser(request, wsHandler, attributes);
    }
}
