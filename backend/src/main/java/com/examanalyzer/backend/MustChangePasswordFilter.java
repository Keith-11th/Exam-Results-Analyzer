package com.examanalyzer.backend;

import java.io.IOException;
import java.util.Set;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Blocks access to protected API endpoints when a signed-in user still has a
 * default one-time password (mustChangePassword == true), allowing only
 * /api/auth/me, /api/auth/change-password, and /api/auth/logout.
 */
public class MustChangePasswordFilter extends OncePerRequestFilter {

    private static final Set<String> ALLOWED_WHILE_OTP_PENDING = Set.of(
            "/api/auth/me",
            "/api/auth/change-password",
            "/api/auth/logout",
            "/api/auth/login",
            "/api/auth/register"
    );

    private final UserRepository users;

    public MustChangePasswordFilter(UserRepository users) {
        this.users = users;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String path = request.getRequestURI();
        if (path.startsWith("/api/") && !ALLOWED_WHILE_OTP_PENDING.contains(path)) {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getName())) {
                boolean mustChange = users.findByEmail(auth.getName())
                        .map(UserEntity::isMustChangePassword)
                        .orElse(false);
                if (mustChange) {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType("application/json");
                    response.getWriter().write(
                            "{\"error\":\"You must change your default one-time password before continuing.\","
                                    + "\"mustChangePassword\":true}");
                    return;
                }
            }
        }

        filterChain.doFilter(request, response);
    }
}
