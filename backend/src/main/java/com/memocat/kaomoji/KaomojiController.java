package com.memocat.kaomoji;

import com.memocat.kaomoji.KaomojiService.OursDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

/** (◕ᴗ◕) « ★ Les nôtres » (see KaomojiService): the shared list, one more, one less. */
@RestController
@RequestMapping("/api/kaomoji/ours")
public class KaomojiController {

    private final KaomojiService kaomoji;

    public KaomojiController(KaomojiService kaomoji) {
        this.kaomoji = kaomoji;
    }

    public record AddRequest(String kaomoji, Integer hue, String life, String exit, Boolean rainbow) {
    }

    @GetMapping
    public List<OursDto> list(Principal principal) {
        return kaomoji.list(principal.getName());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OursDto add(Principal principal, @RequestBody(required = false) AddRequest request) {
        return request == null ? kaomoji.add(principal.getName(), null, null, null)
                : kaomoji.add(principal.getName(), request.kaomoji(), request.hue(), request.life(), request.exit(), request.rainbow());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(Principal principal, @PathVariable Long id) {
        kaomoji.remove(principal.getName(), id);
    }
}
