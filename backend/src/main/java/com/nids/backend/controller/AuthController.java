package com.nids.backend.controller;

import com.nids.backend.dto.AuthRequest;
import com.nids.backend.model.User;
import com.nids.backend.repository.UserRepository;
import com.nids.backend.security.JwtTokenProvider;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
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

    @PostMapping("/login")
    public ResponseEntity<?> authenticateUser(@RequestBody AuthRequest loginRequest, HttpServletResponse response) {
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(loginRequest.getUsername(), loginRequest.getPassword())
            );

            SecurityContextHolder.getContext().setAuthentication(authentication);
            String jwt = tokenProvider.generateToken(loginRequest.getUsername());

            // 900 seconds = 15 minutes
            response.setHeader("Set-Cookie", "jwt=" + jwt + "; Path=/; Max-Age=900; HttpOnly; SameSite=Strict; Secure");

            return ResponseEntity.ok().body("{\"message\": \"User successfully authenticated.\"}");
        } catch (org.springframework.security.core.AuthenticationException e) {
            return ResponseEntity.status(401).body("{\"message\": \"Invalid username or password.\"}");
        }
    }

    @PostMapping("/register")
    public ResponseEntity<?> registerUser(@RequestBody Map<String, String> signUpRequest) {
        String username = signUpRequest.get("username");
        String password = signUpRequest.get("password");
        String email = signUpRequest.getOrDefault("email", "");
        String organization = signUpRequest.getOrDefault("organization", "");

        if (userRepository.findByUsername(username).isPresent()) {
            return ResponseEntity.badRequest().body("{\"message\": \"Username is already taken.\"}");
        }

        User user = new User();
        user.setUsername(username);
        user.setPassword(passwordEncoder.encode(password));
        user.setEmail(email);
        user.setOrganization(organization);
        user.setRole("USER");
        user.setEnabled(true);

        userRepository.save(user);

        return ResponseEntity.ok("{\"message\": \"User registered successfully.\"}");
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logoutUser(HttpServletResponse response) {
        response.setHeader("Set-Cookie", "jwt=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict; Secure");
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
