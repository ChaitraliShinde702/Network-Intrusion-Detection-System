package com.nids.backend.security;

import java.security.Principal;

/**
 * Minimal {@link Principal} attached to an authenticated WebSocket session.
 * Its name is the username extracted from the JWT during the handshake; the
 * STOMP subscription interceptor uses it to enforce per-user topic ownership.
 */
public class StompPrincipal implements Principal {

    private final String name;

    public StompPrincipal(String name) {
        this.name = name;
    }

    @Override
    public String getName() {
        return name;
    }
}
