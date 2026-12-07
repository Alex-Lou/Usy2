package com.memocat.chat.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * (✦) A companion's trip from one phone to the other (« Pip en voyage »), passed on as is, never
 * stored: {@code door} this phone can (or no longer can) welcome a visitor ({@code open}); {@code go}
 * mine leaves toward you ({@code who}, at height {@code y}, 0 top … 1 bottom); {@code caught} it has
 * arrived here; {@code home} yours goes back to you; {@code call} I call mine back. {@code mode}: how
 * mine goes (« toss »: thrown, « visit »: by itself). {@code who} on a {@code door}: my companion. {@code from}: set
 * by the server (the sender), never trusted from the phone.
 */
public record CompanionTrip(@NotNull @Pattern(regexp = "door|go|caught|home|call") String type,
                      @Pattern(regexp = "miko|bulle|mochi|pip|luna|nuage") String who,
                      @DecimalMin("0") @DecimalMax("1") Double y,
                      Boolean open,
                      @Pattern(regexp = "toss|visit") String mode,
                      Long from) {

    public CompanionTrip withSender(Long sender) {
        return new CompanionTrip(type, who, y, open, mode, sender);
    }
}
