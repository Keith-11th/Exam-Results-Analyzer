package com.examanalyzer.backend;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Seeds a default School Admin account on startup if it does not yet exist.
 * The admin account starts with the configured default OTP and is required to
 * set a personal password on first sign-in.
 */
@Component
public class SecurityBootstrap implements CommandLineRunner {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String adminEmail;
    private final String adminName;
    private final String defaultOtp;

    public SecurityBootstrap(
            UserRepository users,
            PasswordEncoder encoder,
            @Value("${app.security.admin-email:admin@school.edu}") String adminEmail,
            @Value("${app.security.admin-name:School Admin}") String adminName,
            @Value("${app.security.default-otp:School@2026}") String defaultOtp) {
        this.users = users;
        this.encoder = encoder;
        this.adminEmail = adminEmail.trim().toLowerCase();
        this.adminName = adminName.trim();
        this.defaultOtp = defaultOtp;
    }

    @Override
    public void run(String... args) {
        if (!adminEmail.isEmpty() && !users.existsByEmail(adminEmail)) {
            UserEntity admin = new UserEntity();
            admin.setName(adminName);
            admin.setEmail(adminEmail);
            admin.setPasswordHash(encoder.encode(defaultOtp));
            admin.setRole("ADMIN");
            admin.setMustChangePassword(true);
            users.save(admin);
        }
    }
}
