package com.nids.backend.controller;

import com.nids.backend.dto.AuthRequest;
import com.nids.backend.model.User;
import com.nids.backend.repository.UserRepository;
import com.nids.backend.security.JwtTokenProvider;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider tokenProvider;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    /** Token lifetime; the auth cookie's Max-Age is kept in sync with this. */
    @Value("${nids.jwt.expiration-ms:86400000}")
    private long jwtExpirationMs;

    /**
     * Whether to mark the auth cookie Secure (HTTPS-only). Defaults to false so
     * local HTTP development works; set NIDS_COOKIE_SECURE=true in production so
     * the JWT cookie is never sent over plaintext HTTP.
     */
    @Value("${nids.cookie.secure:false}")
    private boolean cookieSecure;

    private String buildAuthCookie(String jwt, long maxAgeSeconds) {
        StringBuilder sb = new StringBuilder();
        sb.append("jwt=").append(jwt)
          .append("; Path=/; Max-Age=").append(maxAgeSeconds)
          .append("; HttpOnly; SameSite=Lax");
        if (cookieSecure) {
            sb.append("; Secure");
        }
        return sb.toString();
    }

    @PostMapping("/login")
    public ResponseEntity<?> authenticateUser(@RequestBody AuthRequest loginRequest, HttpServletResponse response) {
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(loginRequest.getUsername(), loginRequest.getPassword())
            );

            SecurityContextHolder.getContext().setAuthentication(authentication);
            String jwt = tokenProvider.generateToken(loginRequest.getUsername());

            // Keep the cookie lifetime aligned with the token's actual expiry so
            // the session doesn't appear to end while the token is still valid.
            response.setHeader("Set-Cookie", buildAuthCookie(jwt, jwtExpirationMs / 1000));

            return ResponseEntity.ok().body("{\"message\": \"User successfully authenticated.\"}");
        } catch (org.springframework.security.core.AuthenticationException e) {
            return ResponseEntity.status(401).body("{\"message\": \"Invalid username or password.\"}");
        }
    }

    // Public self-registration has been removed. Admins create accounts through
    // POST /api/admin/users (see AdminController).

    @PostMapping("/logout")
    public ResponseEntity<?> logoutUser(HttpServletResponse response) {
        response.setHeader("Set-Cookie", buildAuthCookie("", 0));
        return ResponseEntity.ok().body("{\"message\": \"User successfully logged out.\"}");
    }

    @GetMapping("/me")
    public ResponseEntity<?> getMe(Authentication authentication) {
        if (authentication != null && authentication.isAuthenticated() && !authentication.getPrincipal().equals("anonymousUser")) {
            String username = authentication.getName();
            User user = userRepository.findByUsername(username).orElse(null);
            if (user != null) {
                Map<String, Object> data = new HashMap<>();
                data.put("username", user.getUsername());
                data.put("role", user.getRole());
                data.put("email", user.getEmail());
                data.put("organization", user.getOrganization());
                data.put("apiKey", user.getApiKey());
                data.put("agentLastSeen", user.getAgentLastSeen());
                return ResponseEntity.ok(data);
            }
        }
        return ResponseEntity.status(401).body("{\"message\": \"Not authenticated\"}");
    }
}
