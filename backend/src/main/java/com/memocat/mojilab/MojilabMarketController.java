package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import com.memocat.mojilab.MojilabMarketService.ItemDto;
import com.memocat.mojilab.MojilabMarketService.PageDto;
import com.memocat.mojilab.MojilabService.CreationDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.UUID;

/** (⇄) Mojilab's common market (see MojilabMarketService): what is there, one of mine deposited or withdrawn, one taken. */
@RestController
@RequestMapping("/api/mojilab/market")
public class MojilabMarketController {

    private final MojilabMarketService market;

    public MojilabMarketController(MojilabMarketService market) {
        this.market = market;
    }

    public record DepositRequest(JsonNode recipe) {
    }

    @GetMapping
    public PageDto list(Principal principal, @RequestParam(required = false) String before, @RequestParam(required = false) Integer limit) {
        return market.list(principal.getName(), before, limit);
    }

    /** {@code clientId}: the creation deposited (the same one again: the same deposit). */
    @PutMapping("/mine/{clientId}")
    public ItemDto deposit(Principal principal, @PathVariable UUID clientId, @RequestBody(required = false) DepositRequest request) {
        return market.deposit(principal.getName(), clientId, request == null ? null : request.recipe());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void withdraw(Principal principal, @PathVariable long id) {
        market.withdraw(principal.getName(), id);
    }

    @PostMapping("/{id}/take")
    public CreationDto take(Principal principal, @PathVariable long id) {
        return market.take(principal.getName(), id);
    }
}
