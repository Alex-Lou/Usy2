package com.memocat.call;

import com.memocat.call.dto.CallSignal;
import com.memocat.call.dto.IceServersDto;
import com.memocat.chat.dto.MessageDto;
import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

/** Voice and video calls (see CallService); the phones then talk through CallSignalController. */
@RestController
@RequestMapping("/api/calls")
public class CallController {

    private final CallService calls;
    private final TurnCredentials turn;
    private final UserRepository users;

    public CallController(CallService calls, TurnCredentials turn, UserRepository users) {
        this.calls = calls;
        this.turn = turn;
        this.users = users;
    }

    public record StartCall(boolean video) {
    }

    @PostMapping
    public MessageDto start(Principal principal, @RequestBody StartCall request) {
        return calls.start(principal.getName(), request.video());
    }

    @PostMapping("/{id}/answer")
    public MessageDto answer(Principal principal, @PathVariable Long id) {
        return calls.answer(principal.getName(), id);
    }

    @PostMapping("/{id}/decline")
    public MessageDto decline(Principal principal, @PathVariable Long id) {
        return calls.decline(principal.getName(), id);
    }

    @PostMapping("/{id}/end")
    public MessageDto end(Principal principal, @PathVariable Long id) {
        return calls.end(principal.getName(), id);
    }

    /** What the caller said while it rang (offer, network paths): the one called connects at once. */
    @GetMapping("/{id}/early")
    public List<CallSignal> early(Principal principal, @PathVariable Long id) {
        return calls.early(principal.getName(), id);
    }

    /** « Still here », every few seconds during a call (see CallService#sweep). */
    @PostMapping("/{id}/alive")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void alive(Principal principal, @PathVariable Long id) {
        calls.alive(principal.getName(), id);
    }

    /** Where the phones may meet (our relay), with a password for this user. */
    @GetMapping("/ice")
    public IceServersDto ice(Principal principal) {
        User me = users.findByUsername(principal.getName()).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        return turn.forUser(me.getId());
    }
}
