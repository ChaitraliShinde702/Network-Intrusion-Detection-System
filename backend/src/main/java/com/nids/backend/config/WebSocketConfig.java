package com.nids.backend.config;

import com.nids.backend.security.JwtHandshakeInterceptor;
import com.nids.backend.security.StompSubscriptionInterceptor;
import com.nids.backend.security.UserHandshakeHandler;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtHandshakeInterceptor jwtHandshakeInterceptor;
    private final UserHandshakeHandler userHandshakeHandler;
    private final StompSubscriptionInterceptor stompSubscriptionInterceptor;

    /**
     * Allowed handshake origins. Like CORS for the REST API, this must NOT be a
     * wildcard now that the handshake is authenticated via the cookie. Shares the
     * nids.cors.allowed-origins property so both stay in sync.
     */
    @Value("${nids.cors.allowed-origins:http://localhost,http://localhost:80,http://localhost:5173,http://localhost:3000}")
    private String[] allowedOrigins;

    public WebSocketConfig(JwtHandshakeInterceptor jwtHandshakeInterceptor,
                           UserHandshakeHandler userHandshakeHandler,
                           StompSubscriptionInterceptor stompSubscriptionInterceptor) {
        this.jwtHandshakeInterceptor = jwtHandshakeInterceptor;
        this.userHandshakeHandler = userHandshakeHandler;
        this.stompSubscriptionInterceptor = stompSubscriptionInterceptor;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic");
        config.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Authenticate the handshake (cookie -> Principal) and restrict origins.
        registry.addEndpoint("/ws-nids")
                .setHandshakeHandler(userHandshakeHandler)
                .addInterceptors(jwtHandshakeInterceptor)
                .setAllowedOrigins(allowedOrigins)
                .withSockJS();
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        // Enforce per-user topic ownership on every SUBSCRIBE.
        registration.interceptors(stompSubscriptionInterceptor);
    }
}
