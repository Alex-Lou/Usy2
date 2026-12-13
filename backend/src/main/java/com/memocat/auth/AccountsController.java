package com.memocat.auth;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

/** Réglages › Comptes, account n°1 alone (see {@link AccountsAdmin}). Each change answers the list as it now is. */
@RestController
@RequestMapping("/api/accounts")
public class AccountsController {

    private final AccountsAdmin accounts;

    public AccountsController(AccountsAdmin accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    public List<AccountsAdmin.AccountView> list(Principal principal) {
        return accounts.list(principal.getName());
    }

    @PostMapping("/{id}/block")
    public List<AccountsAdmin.AccountView> block(Principal principal, @PathVariable long id) {
        return accounts.block(principal.getName(), id, false);
    }

    @PostMapping("/{id}/block-for-good")
    public List<AccountsAdmin.AccountView> blockForGood(Principal principal, @PathVariable long id) {
        return accounts.block(principal.getName(), id, true);
    }

    @PostMapping("/{id}/unblock")
    public List<AccountsAdmin.AccountView> unblock(Principal principal, @PathVariable long id) {
        return accounts.unblock(principal.getName(), id);
    }
}
