package com.memocat.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.MessageSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.util.DisconnectedClientHelper;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Every error of the API, answered the same way:
 * {@code {timestamp, status, error, code, message}}, plus {@code traceId} on a server fault.
 * <ul>
 *   <li>{@code code}: the key of the error (« chat.message.notFound »), for the app to react to;</li>
 *   <li>{@code message}: its words, from {@code i18n/errors.properties}, for the person;</li>
 *   <li>{@code traceId}: on a 5xx only, the same id as in the server's log line, so a report
 *       from the app leads straight to its stack trace. The person never sees the trace itself.</li>
 * </ul>
 * Spring's own errors (unknown route, wrong method, unreadable body…) go through
 * {@link ResponseEntityExceptionHandler} and come out in this same shape; anything else is a
 * fault of the server: logged with its trace id, answered with calm words and nothing of its inside.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);
    private static final Object[] NO_ARGS = {};

    private final MessageSource words;

    public ApiExceptionHandler(MessageSource words) {
        this.words = words;
    }

    /** Ours: the status, code and values the exception carries. */
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Object> handleApi(ApiException ex) {
        ErrorCode code = ex.code() != null ? ex.code() : CommonError.forStatus(ex.status());
        String message = ex.code() != null ? null : ex.getMessage();
        Map<String, Object> body = body(ex.status(), code, ex.args(), message, null);
        if (ex instanceof ChallengeException) {
            body.put("challenge", "questions"); // the app then shows the trap's questions
        }
        return ResponseEntity.status(ex.status()).body(body);
    }

    /** Login refused or connection run out: its words are the auth's own (not yet codes). */
    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<Object> handleBadCredentials(BadCredentialsException ex) {
        return answer(HttpStatus.UNAUTHORIZED, new HttpHeaders(), CommonError.UNAUTHORIZED, NO_ARGS, ex.getMessage(), null);
    }

    /** Spring Security's, should one reach a controller: the same answers as its filters give. */
    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<Object> handleAuthentication(AuthenticationException ex) {
        return answer(HttpStatus.UNAUTHORIZED, new HttpHeaders(), CommonError.UNAUTHORIZED, NO_ARGS, null, null);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Object> handleAccessDenied(AccessDeniedException ex) {
        return answer(HttpStatus.FORBIDDEN, new HttpHeaders(), CommonError.FORBIDDEN, NO_ARGS, null, null);
    }

    /** Anything else: a fault of the server. Logged with its id; the app gets calm words and the id. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Object> handleUnexpected(Exception ex, HttpServletRequest request, HttpServletResponse response) {
        if (DisconnectedClientHelper.isClientDisconnectedException(ex)) {
            return null; // the phone left mid-answer (a download stopped): nobody to answer
        }
        String traceId = traceId();
        log.error("Unexpected error [{}] {} {}", traceId, request.getMethod(), route(request), ex);
        if (response.isCommitted()) {
            return null; // already half-sent (a file): too late for a JSON answer
        }
        return answer(HttpStatus.INTERNAL_SERVER_ERROR, new HttpHeaders(), CommonError.UNEXPECTED, NO_ARGS, null, traceId);
    }

    /** Spring's own errors, in our shape (keeping their headers, e.g. « Allow » on a 405). */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
                                                             HttpStatusCode status, WebRequest request) {
        ErrorCode code = CommonError.forStatus(status);
        Object[] args = NO_ARGS;
        String message = null;
        if (ex instanceof MaxUploadSizeExceededException) {
            status = HttpStatus.BAD_REQUEST; // as the app has always been told
            code = CommonError.FILE_TOO_LARGE;
        } else if (ex instanceof MethodArgumentNotValidException invalid) {
            code = CommonError.INVALID_FIELD;
            args = new Object[] {invalid.getBindingResult().getFieldErrors().stream()
                    .findFirst().map(fe -> fe.getField()).orElse("?")};
        } else if (ex instanceof ResponseStatusException rse && rse.getReason() != null) {
            message = rse.getReason(); // still in words (not yet codes)
        }
        String traceId = null;
        if (status.is5xxServerError()) {
            traceId = traceId();
            HttpServletRequest raw = request instanceof ServletWebRequest swr ? swr.getRequest() : null;
            log.error("Server error [{}] {} {}", traceId, raw == null ? "?" : raw.getMethod(), raw == null ? "?" : route(raw), ex);
        }
        return super.handleExceptionInternal(ex, body(status, code, args, message, traceId), headers, status, request);
    }

    private ResponseEntity<Object> answer(HttpStatusCode status, HttpHeaders headers, ErrorCode code, Object[] args,
                                          String message, String traceId) {
        return ResponseEntity.status(status).headers(headers).body(body(status, code, args, message, traceId));
    }

    /** {@code message}: the words already written (not yet codes); null: the code's own words. */
    private Map<String, Object> body(HttpStatusCode status, ErrorCode code, Object[] args, String message, String traceId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("timestamp", Instant.now().toString());
        body.put("status", status.value());
        body.put("error", status instanceof HttpStatus known ? known.getReasonPhrase() : String.valueOf(status.value()));
        body.put("code", code.key());
        body.put("message", message != null ? message : words(code, args));
        if (traceId != null) {
            body.put("traceId", traceId);
        }
        return body;
    }

    /** The words of a code; its key if the file lacks it (ErrorCatalogTest keeps that from happening). */
    private String words(ErrorCode code, Object[] args) {
        return words.getMessage(code.key(), args.length == 0 ? null : args, code.key(), Locale.FRENCH);
    }

    /** The route's pattern (« /api/messages/{id} »), never the address itself: it may carry a token. */
    private static String route(HttpServletRequest request) {
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        return pattern != null ? pattern.toString() : "(no route)";
    }

    private static String traceId() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
