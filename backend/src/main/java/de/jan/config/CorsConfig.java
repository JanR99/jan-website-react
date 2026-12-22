package de.jan.config;

import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import java.util.List;

@Configuration
public class CorsConfig {

    private static final List<String> PROD_ORIGINS = List.of("https://jan-website.de");
    private static final List<String> DEV_ORIGINS = List.of(
            "http://localhost:*",
            "http://192.168.*.*:*",
            "https://jan-website.de"
    );

    @Bean
    public FilterRegistrationBean<CorsFilter> corsFilter(CloudRun cloudRun) {
        UrlBasedCorsConfigurationSource prodSource = sourceFor(PROD_ORIGINS);
        UrlBasedCorsConfigurationSource devSource = sourceFor(DEV_ORIGINS);
        CorsConfigurationSource source = request ->
                (cloudRun.isActive() ? prodSource : devSource).getCorsConfiguration(request);

        // Explicit HIGHEST_PRECEDENCE so this filter always runs first (outermost).
        // Without it, a plain @Bean Filter gets the lowest priority by default and
        // runs LAST, right before the servlet
        FilterRegistrationBean<CorsFilter> registrationBean = new FilterRegistrationBean<>(new CorsFilter(source));
        registrationBean.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return registrationBean;
    }

    private static UrlBasedCorsConfigurationSource sourceFor(List<String> origins) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        // authentication uses Authorization: Bearer headers, never cookies
        config.setAllowCredentials(false);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        source.registerCorsConfiguration("/v3/**", config);
        return source;
    }
}