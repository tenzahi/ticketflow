package com.ticketflow.ticket_service.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record AchatBilletRequest(
        @NotNull @Positive Long spectateurId,
        @NotNull @Positive Long eventId,
        @NotNull @Positive Long seatId) {
}
