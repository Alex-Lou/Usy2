package com.memocat.web;

import com.memocat.chat.ChatError;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Every error comes out the same way: {status, error, code, message} (+ traceId on a fault), in calm words. */
@ExtendWith(OutputCaptureExtension.class)
class ApiExceptionHandlerTest {

    record Note(@NotBlank String content) {
    }

    @RestController
    static class Probe {
        @GetMapping("/probe/coded")
        void coded() {
            throw new ContentValidationException(ChatError.MESSAGE_TOO_LONG, 2000);
        }

        @GetMapping("/probe/odd-value")
        void oddValue() {
            throw new ContentValidationException(ChatError.MESSAGE_TOO_LONG, "not a number");
        }

        @GetMapping("/probe/shared")
        void shared() {
            throw new ConflictException(CommonError.CONFLICT);
        }

        @GetMapping("/probe/challenge")
        void challenge() {
            throw new ChallengeException(CommonError.TOO_SOON);
        }

        @GetMapping("/probe/guardian")
        void guardian() {
            throw new ResourceNotFoundException(CommonError.NOT_FOUND);
        }

        @GetMapping("/probe/boom/{token}")
        void boom(@PathVariable String token) {
            throw new IllegalStateException("kaboom");
        }

        @GetMapping("/probe/status")
        void status() {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "a reason only for the logs");
        }

        @GetMapping("/probe/heavy")
        void heavy() {
            throw new MaxUploadSizeExceededException(1);
        }

        @GetMapping("/probe/gone")
        void gone() throws java.io.IOException {
            throw new java.io.IOException("Broken pipe");
        }

        @GetMapping("/probe/number")
        int number(@RequestParam int n) {
            return n;
        }

        @PostMapping("/probe/note")
        void note(@Valid @RequestBody Note note) {
        }
    }

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(new Probe())
                .setControllerAdvice(new ApiExceptionHandler(ErrorCatalogTest.messages()))
                .build();
    }

    @Test
    void aCodedErrorGetsItsWordsAndValues() throws Exception {
        mvc.perform(get("/probe/coded"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.code").value("chat.message.tooLong"))
                .andExpect(jsonPath("$.message").value("Message trop long (2000 caractères au plus)"))
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.traceId").doesNotExist());
    }

    /** A value of the wrong kind still gives an answer: its code, and words without the value. */
    @Test
    void aValueOfTheWrongKindDoesNotBreakTheAnswer() throws Exception {
        mvc.perform(get("/probe/odd-value"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("chat.message.tooLong"))
                .andExpect(jsonPath("$.message").value(containsString("Message trop long")));
    }

    @Test
    void aSharedCodeGetsItsCommonWords() throws Exception {
        mvc.perform(get("/probe/shared"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("common.conflict"))
                .andExpect(jsonPath("$.message").value("Ça a changé entre-temps : recharge, puis réessaie."));
    }

    @Test
    void theLoginTrapKeepsItsChallenge() throws Exception {
        mvc.perform(get("/probe/challenge"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value("Doucement : réessaie dans un instant."))
                .andExpect(jsonPath("$.challenge").value("questions"));
    }

    /** Anya asking for one of Ilya's tools gets exactly what a route that does not exist gives. */
    @Test
    void aGuardianOnlyRouteLooksLikeNoRouteAtAll() throws Exception {
        MvcResult tool = mvc.perform(get("/probe/guardian")).andExpect(status().isNotFound()).andReturn();
        MvcResult none = mvc.perform(get("/api/nothing-here")).andExpect(status().isNotFound()).andReturn();
        assertThat(withoutTime(tool)).isEqualTo(withoutTime(none));
        assertThat(withoutTime(tool)).contains("\"code\":\"common.notFound\"");
    }

    private static String withoutTime(MvcResult r) throws Exception {
        return r.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8)
                .replaceAll("\"timestamp\":\"[^\"]*\",?", "");
    }

    @Test
    void aFaultGivesCalmWordsAndAnIdThatLeadsToTheLog(CapturedOutput log) throws Exception {
        MvcResult r = mvc.perform(get("/probe/boom/secret-token-123"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("common.unexpected"))
                .andExpect(jsonPath("$.message").value("Quelque chose a coincé de notre côté. Réessaie dans un instant."))
                .andExpect(jsonPath("$.traceId").value(matchesPattern("[0-9a-f]{8}")))
                .andReturn();
        String body = r.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(body).doesNotContain("kaboom").doesNotContain("IllegalState").doesNotContain("secret-token-123");
        String traceId = body.replaceAll(".*\"traceId\":\"([0-9a-f]{8})\".*", "$1");
        assertThat(log.getOut()).contains("[" + traceId + "] GET /probe/boom/{token}").contains("kaboom")
                .doesNotContain("secret-token-123");
    }

    /** A status thrown by Spring or a library: the words of its status, never its English reason. */
    @Test
    void aSpringStatusGetsTheWordsOfItsStatus() throws Exception {
        mvc.perform(get("/probe/status"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("common.notFound"))
                .andExpect(jsonPath("$.message").value("Ce que tu cherches n'existe pas (ou plus)."));
    }

    @Test
    void aTooHeavyFileIsStillA400() throws Exception {
        mvc.perform(get("/probe/heavy"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("common.fileTooLarge"))
                .andExpect(jsonPath("$.message").value("Fichier trop lourd (images : 5 Mo, documents : 10 Mo, vidéos : 100 Mo)"));
    }

    @Test
    void aPhoneThatLeftIsNotAFault(CapturedOutput log) throws Exception {
        mvc.perform(get("/probe/gone"));
        assertThat(log.getOut()).doesNotContain("Unexpected error");
    }

    @Test
    void springsOwnErrorsComeOutTheSameWay() throws Exception {
        mvc.perform(get("/probe/number").param("n", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("common.badRequest"))
                .andExpect(jsonPath("$.message").value("Cette demande n'est pas comprise."));
        mvc.perform(get("/probe/number"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("common.badRequest"));
        mvc.perform(post("/probe/coded"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(header().string("Allow", containsString("GET")))
                .andExpect(jsonPath("$.code").value("common.methodNotAllowed"));
        mvc.perform(post("/probe/note").contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("common.badRequest"));
        mvc.perform(post("/probe/note").contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("common.unsupportedMedia"));
    }

    @Test
    void anInvalidFieldIsNamed() throws Exception {
        mvc.perform(post("/probe/note").contentType(MediaType.APPLICATION_JSON).content("{\"content\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("common.invalidField"))
                .andExpect(jsonPath("$.message").value("Le champ « content » n'est pas valide."));
    }
}
