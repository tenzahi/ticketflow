package com.ticketflow.ticket_service.service;

import com.ticketflow.seat_service.grpc.HoldSeatRequest;
import com.ticketflow.seat_service.grpc.ReleaseSeatRequest;
import com.ticketflow.seat_service.grpc.SeatServiceGrpc;
import io.grpc.Deadline;
import io.grpc.StatusRuntimeException;
import net.devh.boot.grpc.client.inject.GrpcClient;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.concurrent.TimeUnit;

@Service
public class SeatHoldClient {

    @GrpcClient("seat-service")
    private SeatServiceGrpc.SeatServiceBlockingStub seatService;

    public HeldSeat holdSeat(long eventId, long seatId) {
        try {
            var response = seatService
                    .withDeadline(Deadline.after(3, TimeUnit.SECONDS))
                    .holdSeat(HoldSeatRequest.newBuilder()
                            .setEventId(eventId)
                            .setSeatId(seatId)
                            .build());
            return new HeldSeat(response.getHeld(),
                    response.getHeld() ? new BigDecimal(response.getPrice()) : null);
        } catch (StatusRuntimeException exception) {
            throw mapSeatServiceFailure(exception);
        }
    }

    public boolean releaseSeat(long eventId, long seatId) {
        try {
            return seatService
                    .withDeadline(Deadline.after(3, TimeUnit.SECONDS))
                    .releaseSeat(ReleaseSeatRequest.newBuilder()
                            .setEventId(eventId)
                            .setSeatId(seatId)
                            .build())
                    .getReleased();
        } catch (StatusRuntimeException exception) {
            throw mapSeatServiceFailure(exception);
        }
    }

    private ResponseStatusException mapSeatServiceFailure(StatusRuntimeException exception) {
        HttpStatus httpStatus = switch (exception.getStatus().getCode()) {
            case INVALID_ARGUMENT -> HttpStatus.BAD_REQUEST;
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case UNAVAILABLE, DEADLINE_EXCEEDED -> HttpStatus.SERVICE_UNAVAILABLE;
            default -> HttpStatus.BAD_GATEWAY;
        };
        return new ResponseStatusException(
                httpStatus, "Seat service request failed: " + exception.getStatus().getCode(), exception);
    }

    public record HeldSeat(boolean held, BigDecimal price) {
    }
}
