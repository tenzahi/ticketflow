package com.ticketflow.ticket_service.controller;

import com.ticketflow.ticket_service.service.SeatHoldClient;
import com.ticketflow.ticket_service.service.SeatHoldClient.HeldSeat;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SeatHoldControllerTest {

    private final SeatHoldClient seatHoldClient = mock(SeatHoldClient.class);
    private final SeatHoldController controller = new SeatHoldController(seatHoldClient);

    @Test
    void returnsNoContentWhenSeatIsHeld() {
        when(seatHoldClient.holdSeat(7L, 12L)).thenReturn(new HeldSeat(true, new BigDecimal("50.00")));

        assertEquals(HttpStatus.NO_CONTENT, controller.holdSeat(7L, 12L).getStatusCode());
    }

    @Test
    void returnsConflictWhenSeatIsAlreadyHeld() {
        when(seatHoldClient.holdSeat(7L, 12L)).thenReturn(new HeldSeat(false, null));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> controller.holdSeat(7L, 12L));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
    }
}
