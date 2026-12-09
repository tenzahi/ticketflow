package com.ticketflow.ticket_service.exception;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

/**
 * Transforme toutes les exceptions des controleurs REST en une reponse JSON uniforme ({@link ApiError}).
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger logger = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** Corps de requete invalide (@Valid) : 400 avec le detail de chaque champ. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiError> handleValidation(
            MethodArgumentNotValidException exception, HttpServletRequest request) {
        List<ApiError.FieldErrorDetail> errors = exception.getBindingResult().getFieldErrors().stream()
                .map(error -> new ApiError.FieldErrorDetail(error.getField(), error.getDefaultMessage()))
                .toList();
        return build(HttpStatus.BAD_REQUEST, "Les informations envoyées ne sont pas valides.", request, errors);
    }

    /** JSON illisible ou mal forme. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiError> handleUnreadableBody(
            HttpMessageNotReadableException exception, HttpServletRequest request) {
        return build(HttpStatus.BAD_REQUEST, "Le corps de la requête n'est pas un JSON valide.", request, List.of());
    }

    /** Identifiant non numerique dans l'adresse, par exemple /billets/abc. */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiError> handleTypeMismatch(
            MethodArgumentTypeMismatchException exception, HttpServletRequest request) {
        return build(HttpStatus.BAD_REQUEST, "Paramètre invalide : " + exception.getName(), request, List.of());
    }

    /** Erreurs metier levees par les services (404, 409, 503...). */
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiError> handleResponseStatus(
            ResponseStatusException exception, HttpServletRequest request) {
        String message = exception.getReason() != null ? exception.getReason() : "La demande a échoué.";
        return build(exception.getStatusCode(), message, request, List.of());
    }

    /** Deux demandes ont modifie le meme billet en meme temps (@Version). */
    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ApiError> handleConcurrentUpdate(
            ObjectOptimisticLockingFailureException exception, HttpServletRequest request) {
        return build(HttpStatus.CONFLICT,
                "Ce billet vient d'être modifié par une autre demande. Réessayez.", request, List.of());
    }

    /** Contrainte de base de donnees violee (cle etrangere, unicite). */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiError> handleDataIntegrity(
            DataIntegrityViolationException exception, HttpServletRequest request) {
        return build(HttpStatus.CONFLICT,
                "Opération impossible : ces données sont utilisées ailleurs.", request, List.of());
    }

    /** Le navigateur a ferme le flux des places en direct : rien a renvoyer. */
    @ExceptionHandler(AsyncRequestNotUsableException.class)
    public void handleClientGone(AsyncRequestNotUsableException exception, HttpServletResponse response) {
        // La connexion est deja fermee.
    }

    /** Tout le reste : erreurs Spring MVC connues (404, 405...) ou erreur interne (500). */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleOther(
            Exception exception, HttpServletRequest request, HttpServletResponse response) {
        if (response.isCommitted()) {
            return null;
        }
        if (exception instanceof ErrorResponse errorResponse) {
            HttpStatusCode status = errorResponse.getStatusCode();
            String message = switch (status.value()) {
                case 404 -> "Adresse introuvable.";
                case 405 -> "Méthode non autorisée pour cette adresse.";
                case 415 -> "Format non pris en charge : envoyez du JSON.";
                default -> errorResponse.getBody().getDetail() != null
                        ? errorResponse.getBody().getDetail()
                        : "La demande a échoué.";
            };
            return build(status, message, request, List.of());
        }
        logger.error("Erreur inattendue sur {} {}", request.getMethod(), request.getRequestURI(), exception);
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "Erreur interne du serveur.", request, List.of());
    }

    private static ResponseEntity<ApiError> build(
            HttpStatusCode status, String message, HttpServletRequest request,
            List<ApiError.FieldErrorDetail> errors) {
        HttpStatus known = HttpStatus.resolve(status.value());
        ApiError body = new ApiError(
                Instant.now(),
                status.value(),
                known != null ? known.getReasonPhrase() : "Error",
                message,
                request.getRequestURI(),
                errors);
        return ResponseEntity.status(status).body(body);
    }
}
