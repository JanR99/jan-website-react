package de.jan;

import de.jan.config.CloudRun;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.util.Map;

@EnableScheduling
@SpringBootApplication
public class JanWebsiteBackendApplication {

    static void main(String[] args) {
        SpringApplication app = new SpringApplication(JanWebsiteBackendApplication.class);
        // the OpenAPI spec and Swagger UI are only there for local development
        if (CloudRun.detect()) {
            app.setDefaultProperties(Map.of(
                    "springdoc.swagger-ui.enabled", "false",
                    "springdoc.api-docs.enabled", "false"
            ));
        }
        app.run(args);
    }
}