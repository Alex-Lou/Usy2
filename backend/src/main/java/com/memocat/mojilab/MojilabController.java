package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import com.memocat.mojilab.MojilabService.ChangesDto;
import com.memocat.mojilab.MojilabService.CreationDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.UUID;

/** (⚗) Mojilab (see MojilabService): my creations, what changed (a page at a time), one made or changed, one removed. */
@RestController
@RequestMapping("/api/mojilab/creations")
public class MojilabController {

    private final MojilabService mojilab;

    public MojilabController(MojilabService mojilab) {
        this.mojilab = mojilab;
    }

    public record PutRequest(JsonNode recipe) {
    }

    @GetMapping
    public ChangesDto changes(Principal principal, @RequestParam(required = false) String since, @RequestParam(required = false) Integer limit) {
        return mojilab.changes(principal.getName(), since, limit);
    }

    @PutMapping("/{id}")
    public CreationDto put(Principal principal, @PathVariable UUID id, @RequestBody(required = false) PutRequest request) {
        return mojilab.put(principal.getName(), id, request == null ? null : request.recipe());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(Principal principal, @PathVariable UUID id) {
        mojilab.remove(principal.getName(), id);
    }
}
