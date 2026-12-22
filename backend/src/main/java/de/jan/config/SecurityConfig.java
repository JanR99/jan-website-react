package de.jan.config;

import de.jan.security.SecurityHeadersFilter;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public FilterRegistrationBean<SecurityHeadersFilter> securityHeadersFilter(CloudRun cloudRun) {
        FilterRegistrationBean<SecurityHeadersFilter> registrationBean =
                new FilterRegistrationBean<>(new SecurityHeadersFilter(cloudRun));
        registrationBean.addUrlPatterns("/*");
        // directly after CorsFilter (HIGHEST_PRECEDENCE) so even 401/403/429 responses carry security headers
        registrationBean.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
        return registrationBean;
    }
}