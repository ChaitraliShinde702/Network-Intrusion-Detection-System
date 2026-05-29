package com.nids.backend.security;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.stereotype.Component;

import java.security.Principal;

/**
 * Authorizes STOMP SUBSCRIBE frames so a user can only subscribe to their own
 * per-user topics. Without this, any connected client could subscribe to
 * {@code /topic/alerts/<otherUser>} or {@code /topic/traffic/<otherUser>} and
 * read another tenant's live alerts and packets.
 */
@Component
public class StompSubscriptionInterceptor implements ChannelInterceptor {

    /** Topics whose final path segment must equal the subscriber's username. */
    private static final String[] PER_USER_PREFIXES = {"/topic/alerts/", "/topic/traffic/"};

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(message);

        if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            Principal user = accessor.getUser();
            if (user == null) {
                throw new MessagingException("Unauthenticated WebSocket subscription rejected");
            }

            String destination = accessor.getDestination();
            if (destination != null) {
                for (String prefix : PER_USER_PREFIXES) {
                    if (destination.startsWith(prefix)
                            && !destination.equals(prefix + user.getName())) {
                        throw new MessagingException(
                                "Forbidden: cannot subscribe to another user's topic");
                    }
                }
            }
        }
        return message;
    }
}
