package de.jan.exceptions;

/**
 * Thrown when an external upstream API (such as an offers provider) cannot be reached
 * or returns an unexpected response. Mapped to HTTP 503 Service Unavailable.
 */
public class ExternalServiceException extends RuntimeException {
    public ExternalServiceException(String message) {
        super(message);
    }

    public ExternalServiceException(String message, Throwable cause) {
        super(message, cause);
    }
}
