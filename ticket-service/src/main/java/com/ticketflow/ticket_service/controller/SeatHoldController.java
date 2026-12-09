package com.ticketflow.ticket_service.controller;

import com.ticketflow.ticket_service.service.SeatHoldClient;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/events")
public class SeatHoldController {

    private final SeatHoldClient seatHoldClient;

    public SeatHoldController(SeatHoldClient seatHoldClient) {
        this.seatHoldClient = seatHoldClient;
    }

    @PostMapping("/{eventId}/seats/{seatId}/hold")
    public ResponseEntity<Void> holdSeat(
            @PathVariable long eventId, @PathVariable long seatId) {
        if (!seatHoldClient.holdSeat(eventId, seatId).held()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette place est déjà prise.");
        }
        return ResponseEntity.noContent().build();
    }
}
