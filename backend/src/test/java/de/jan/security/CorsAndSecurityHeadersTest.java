package de.jan.security;

import de.jan.config.CloudRun;
import de.jan.config.CorsConfig;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.filter.CorsFilter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class CorsAndSecurityHeadersTest {

    private static CloudRun cloudRun(boolean active) {
        return new CloudRun() {
            @Override
            public boolean isActive() {
                return active;
            }
        };
    }

    @Test
    void corsOnCloudRun_allowsProductionOriginWithoutCredentials() throws Exception {
        CorsFilter filter = new CorsConfig().corsFilter(cloudRun(true)).getFilter();
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/recipes/list");
        request.addHeader("Origin", "https://jan-website.de");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, new MockFilterChain());

        assertEquals("https://jan-website.de", response.getHeader("Access-Control-Allow-Origin"));
        assertNull(response.getHeader("Access-Control-Allow-Credentials"));
    }

    @Test
    void corsOnCloudRun_rejectsLocalhostAndLanOrigins() throws Exception {
        CorsFilter filter = new CorsConfig().corsFilter(cloudRun(true)).getFilter();

        for (String origin : new String[]{"http://localhost:5173", "http://192.168.1.42:5173"}) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/recipes/list");
            request.addHeader("Origin", origin);
            MockHttpServletResponse response = new MockHttpServletResponse();

            filter.doFilter(request, response, new MockFilterChain());

            assertEquals(403, response.getStatus());
            assertNull(response.getHeader("Access-Control-Allow-Origin"));
        }
    }

    @Test
    void corsLocally_allowsLocalhostAndLanOrigins() throws Exception {
        CorsFilter filter = new CorsConfig().corsFilter(cloudRun(false)).getFilter();

        for (String origin : new String[]{"http://localhost:5173", "http://192.168.1.42:5173", "https://jan-website.de"}) {
            MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/recipes/list");
            request.addHeader("Origin", origin);
            MockHttpServletResponse response = new MockHttpServletResponse();

            filter.doFilter(request, response, new MockFilterChain());

            assertEquals(origin, response.getHeader("Access-Control-Allow-Origin"));
            assertNull(response.getHeader("Access-Control-Allow-Credentials"));
        }
    }

    @Test
    void securityHeaders_setsStandardHeadersAndHstsOnCloudRun() throws Exception {
        SecurityHeadersFilter filter = new SecurityHeadersFilter(cloudRun(true));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/recipes/1/bring");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, new MockFilterChain());

        assertEquals("nosniff", response.getHeader("X-Content-Type-Options"));
        assertEquals("DENY", response.getHeader("X-Frame-Options"));
        assertEquals("strict-origin-when-cross-origin", response.getHeader("Referrer-Policy"));
        assertEquals(SecurityHeadersFilter.HSTS, response.getHeader("Strict-Transport-Security"));
        assertEquals(SecurityHeadersFilter.CSP, response.getHeader("Content-Security-Policy"));
    }

    @Test
    void securityHeaders_locallyOmitsHstsOnPlainHttpAndSkipsCspForSwaggerUi() throws Exception {
        SecurityHeadersFilter filter = new SecurityHeadersFilter(cloudRun(false));

        MockHttpServletRequest apiRequest = new MockHttpServletRequest("GET", "/api/recipes/list");
        MockHttpServletResponse apiResponse = new MockHttpServletResponse();
        filter.doFilter(apiRequest, apiResponse, new MockFilterChain());
        assertNull(apiResponse.getHeader("Strict-Transport-Security"));
        assertEquals(SecurityHeadersFilter.CSP, apiResponse.getHeader("Content-Security-Policy"));

        MockHttpServletRequest swaggerRequest = new MockHttpServletRequest("GET", "/swagger-ui/index.html");
        MockHttpServletResponse swaggerResponse = new MockHttpServletResponse();
        filter.doFilter(swaggerRequest, swaggerResponse, new MockFilterChain());
        assertEquals("nosniff", swaggerResponse.getHeader("X-Content-Type-Options"));
        assertNull(swaggerResponse.getHeader("Content-Security-Policy"));
    }
}
