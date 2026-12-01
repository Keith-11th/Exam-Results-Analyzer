package com.examanalyzer.backend;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

@RestController
@RequestMapping("/api")
public class AuthController {

    public record Credentials(String name, String email, String password) {}

    public record ChangePasswordRequest(String currentPassword, String newPassword) {}

    public record CreateTeacherRequest(String name, String email, String temporaryOtp) {}

    public record ResetOtpRequest(String email, String temporaryOtp) {}

    public record UserInfo(String name, String email, String role, boolean mustChangePassword) {}

    public record ProvisionedTeacher(
            String name, String email, String role, boolean mustChangePassword, String temporaryOtp) {}

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String defaultOtp;
    private final SecurityContextRepository contextRepository = new HttpSessionSecurityContextRepository();

    public AuthController(
            UserRepository users,
            PasswordEncoder encoder,
            @Value("${app.security.default-otp:School@2026}") String defaultOtp) {
        this.users = users;
        this.encoder = encoder;
        this.defaultOtp = defaultOtp;
    }

    private static UserInfo toInfo(UserEntity u) {
        return new UserInfo(u.getName(), u.getEmail(), u.getRole(), u.isMustChangePassword());
    }

    private boolean isAdmin(Authentication auth) {
        if (auth == null) return false;
        return users.findByEmail(auth.getName())
                .map(u -> "ADMIN".equalsIgnoreCase(u.getRole()))
                .orElse(false);
    }

    @PostMapping("/auth/register")
    public ResponseEntity<Object> register(@RequestBody Credentials c,
                                           HttpServletRequest req, HttpServletResponse res) {
        String name = c.name() == null ? "" : c.name().trim();
        String email = c.email() == null ? "" : c.email().trim().toLowerCase();
        String password = c.password() == null ? "" : c.password();

        if (name.isEmpty() || !email.contains("@") || password.length() < 8) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Enter your name, a valid email and a password of at least 8 characters."));
        }
        if (users.existsByEmail(email)) {
            return ResponseEntity.status(409).body(Map.of("error",
                    "An account with that email already exists."));
        }

        UserEntity user = new UserEntity();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(encoder.encode(password));
        user.setRole("TEACHER");
        user.setMustChangePassword(false);
        users.save(user);

        signIn(user, req, res);
        return ResponseEntity.ok(toInfo(user));
    }

    @PostMapping("/auth/login")
    public ResponseEntity<Object> login(@RequestBody Credentials c,
                                        HttpServletRequest req, HttpServletResponse res) {
        String email = c.email() == null ? "" : c.email().trim().toLowerCase();
        String password = c.password() == null ? "" : c.password();

        Optional<UserEntity> found = users.findByEmail(email);
        if (found.isEmpty() || !encoder.matches(password, found.get().getPasswordHash())) {
            return ResponseEntity.status(401).body(Map.of("error", "Wrong email or password."));
        }

        signIn(found.get(), req, res);
        return ResponseEntity.ok(toInfo(found.get()));
    }

    @GetMapping("/auth/me")
    public ResponseEntity<Object> me(Authentication auth) {
        Optional<UserEntity> user = users.findByEmail(auth.getName());
        if (user.isEmpty()) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(toInfo(user.get()));
    }

    @PostMapping("/auth/change-password")
    public ResponseEntity<Object> changePassword(
            @RequestBody ChangePasswordRequest body,
            Authentication auth) {
        Optional<UserEntity> found = users.findByEmail(auth.getName());
        if (found.isEmpty()) {
            return ResponseEntity.status(401).build();
        }
        UserEntity user = found.get();

        String currentPassword = body == null || body.currentPassword() == null ? "" : body.currentPassword();
        String newPassword = body == null || body.newPassword() == null ? "" : body.newPassword();

        if (!encoder.matches(currentPassword, user.getPasswordHash())) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Current password (or default OTP) is incorrect."));
        }
        if (newPassword.length() < 8) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "New password must be at least 8 characters long."));
        }
        if (newPassword.equals(currentPassword)) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "New password must be different from your current password or default OTP."));
        }

        user.setPasswordHash(encoder.encode(newPassword));
        user.setMustChangePassword(false);
        users.save(user);

        return ResponseEntity.ok(toInfo(user));
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<Void> logout(HttpServletRequest req) {
        HttpSession session = req.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        return ResponseEntity.ok().build();
    }

    @GetMapping("/admin/teachers")
    public ResponseEntity<Object> listTeachers(Authentication auth) {
        if (!isAdmin(auth)) {
            return ResponseEntity.status(403).body(Map.of("error", "Admin access required."));
        }
        List<UserInfo> list = users.findAll().stream()
                .map(AuthController::toInfo)
                .toList();
        return ResponseEntity.ok(Map.of(
                "defaultOtp", defaultOtp,
                "teachers", list
        ));
    }

    @PostMapping("/admin/teachers")
    public ResponseEntity<Object> createTeacher(
            @RequestBody CreateTeacherRequest body,
            Authentication auth) {
        if (!isAdmin(auth)) {
            return ResponseEntity.status(403).body(Map.of("error", "Admin access required."));
        }
        String name = body == null || body.name() == null ? "" : body.name().trim();
        String email = body == null || body.email() == null ? "" : body.email().trim().toLowerCase();
        String otp = (body == null || body.temporaryOtp() == null || body.temporaryOtp().isBlank())
                ? defaultOtp
                : body.temporaryOtp().trim();

        if (name.isEmpty() || !email.contains("@")) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Enter the teacher's full name and a valid email address."));
        }
        if (otp.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Temporary OTP must be at least 6 characters."));
        }
        if (users.existsByEmail(email)) {
            return ResponseEntity.status(409).body(Map.of("error",
                    "An account with that email already exists."));
        }

        UserEntity teacher = new UserEntity();
        teacher.setName(name);
        teacher.setEmail(email);
        teacher.setPasswordHash(encoder.encode(otp));
        teacher.setRole("TEACHER");
        teacher.setMustChangePassword(true);
        users.save(teacher);

        return ResponseEntity.ok(new ProvisionedTeacher(
                teacher.getName(),
                teacher.getEmail(),
                teacher.getRole(),
                teacher.isMustChangePassword(),
                otp));
    }

    @PostMapping("/admin/teachers/reset-otp")
    public ResponseEntity<Object> resetTeacherOtp(
            @RequestBody ResetOtpRequest body,
            Authentication auth) {
        if (!isAdmin(auth)) {
            return ResponseEntity.status(403).body(Map.of("error", "Admin access required."));
        }
        String email = body == null || body.email() == null ? "" : body.email().trim().toLowerCase();
        String otp = (body == null || body.temporaryOtp() == null || body.temporaryOtp().isBlank())
                ? defaultOtp
                : body.temporaryOtp().trim();

        if (otp.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Temporary OTP must be at least 6 characters."));
        }

        Optional<UserEntity> found = users.findByEmail(email);
        if (found.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Teacher account not found."));
        }
        UserEntity target = found.get();
        target.setPasswordHash(encoder.encode(otp));
        target.setMustChangePassword(true);
        users.save(target);

        return ResponseEntity.ok(new ProvisionedTeacher(
                target.getName(),
                target.getEmail(),
                target.getRole(),
                target.isMustChangePassword(),
                otp));
    }

    private void signIn(UserEntity user, HttpServletRequest req, HttpServletResponse res) {
        String authority = "ROLE_" + user.getRole().toUpperCase();
        var auth = UsernamePasswordAuthenticationToken.authenticated(
                user.getEmail(), null, List.of(new SimpleGrantedAuthority(authority)));
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, req, res);
    }
}
