package com.ticketflow.ticket_service.exception;

import java.time.Instant;
import java.util.List;

/** Corps JSON renvoyé pour toutes les erreurs de l'API REST. */
public record ApiError(
        Instant timestamp,
        int status,
        String error,
        String message,
        String path,
        List<FieldErrorDetail> errors) {

    /** Champ invalide (erreur de validation 400). */
    public record FieldErrorDetail(String field, String defaultMessage) {
    }
}
