package com.memocat.game;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

/** 🐍 Our bests at Snake. */
@RestController
@RequestMapping("/api/games/snake/best")
public class SnakeController {

    public record ScoreRequest(int score) {
    }

    private final SnakeService snake;

    public SnakeController(SnakeService snake) {
        this.snake = snake;
    }

    @GetMapping
    public SnakeService.Bests bests(Principal principal) {
        return snake.bests(principal.getName());
    }

    @PutMapping
    public SnakeService.Bests record(Principal principal, @RequestBody ScoreRequest request) {
        return snake.record(principal.getName(), request.score());
    }
}
