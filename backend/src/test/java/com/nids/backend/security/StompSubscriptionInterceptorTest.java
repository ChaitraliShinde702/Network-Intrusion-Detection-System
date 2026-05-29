package com.nids.backend.security;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;

import java.security.Principal;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Verifies that the STOMP subscription interceptor enforces per-user topic
 * ownership — the core guarantee that stops one tenant from reading another
 * tenant's live alerts/packets over the WebSocket.
 */
class StompSubscriptionInterceptorTest {

    private final StompSubscriptionInterceptor interceptor = new StompSubscriptionInterceptor();

    private Message<byte[]> subscribe(String destination, Principal user) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        accessor.setDestination(destination);
        if (user != null) {
            accessor.setUser(user);
        }
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }

    @Test
    void allowsSubscriptionToOwnAlertTopic() {
        Message<byte[]> msg = subscribe("/topic/alerts/alice", new StompPrincipal("alice"));
        assertNotNull(interceptor.preSend(msg, null));
    }

    @Test
    void allowsSubscriptionToOwnTrafficTopic() {
        Message<byte[]> msg = subscribe("/topic/traffic/alice", new StompPrincipal("alice"));
        assertNotNull(interceptor.preSend(msg, null));
    }

    @Test
    void rejectsSubscriptionToAnotherUsersAlertTopic() {
        Message<byte[]> msg = subscribe("/topic/alerts/bob", new StompPrincipal("alice"));
        assertThrows(MessagingException.class, () -> interceptor.preSend(msg, null));
    }

    @Test
    void rejectsSubscriptionToAnotherUsersTrafficTopic() {
        Message<byte[]> msg = subscribe("/topic/traffic/bob", new StompPrincipal("alice"));
        assertThrows(MessagingException.class, () -> interceptor.preSend(msg, null));
    }

    @Test
    void rejectsUnauthenticatedSubscription() {
        Message<byte[]> msg = subscribe("/topic/alerts/alice", null);
        assertThrows(MessagingException.class, () -> interceptor.preSend(msg, null));
    }

    @Test
    void rejectsUsernamePrefixImpersonation() {
        // "alice" must not be able to reach "alice2"'s topic via prefix tricks.
        Message<byte[]> msg = subscribe("/topic/alerts/alice2", new StompPrincipal("alice"));
        assertThrows(MessagingException.class, () -> interceptor.preSend(msg, null));
    }

    @Test
    void allowsAuthenticatedSubscriptionToGlobalTopic() {
        // Non per-user topics (e.g. block events) only require authentication.
        Message<byte[]> msg = subscribe("/topic/blocked", new StompPrincipal("alice"));
        assertNotNull(interceptor.preSend(msg, null));
    }

    @Test
    void ignoresNonSubscribeFrames() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SEND);
        accessor.setDestination("/app/whatever");
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
        assertNotNull(interceptor.preSend(msg, null));
    }
}
