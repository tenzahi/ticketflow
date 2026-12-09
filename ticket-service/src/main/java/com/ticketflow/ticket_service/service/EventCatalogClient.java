package com.ticketflow.ticket_service.service;

import com.ticketflow.seat_service.grpc.AvailabilityUpdate;
import com.ticketflow.seat_service.grpc.ListEventsRequest;
import com.ticketflow.seat_service.grpc.ListSeatsRequest;
import com.ticketflow.seat_service.grpc.SeatServiceGrpc;
import com.ticketflow.seat_service.grpc.SeatStatus;
import com.ticketflow.seat_service.grpc.WatchAvailabilityRequest;
import com.ticketflow.ticket_service.dto.EventResponse;
import com.ticketflow.ticket_service.dto.SeatAvailabilityEvent;
import com.ticketflow.ticket_service.dto.SeatResponse;
import io.grpc.Context;
import io.grpc.Deadline;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import net.devh.boot.grpc.client.inject.GrpcClient;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;

/** Lecture des evenements et des places (gRPC), et relais du flux WatchAvailability en SSE. */
@Service
public class EventCatalogClient {

    private static final Duration STREAM_DURATION = Duration.ofMinutes(30);

    @GrpcClient("seat-service")
    private SeatServiceGrpc.SeatServiceBlockingStub seatService;

    @GrpcClient("seat-service")
    private SeatServiceGrpc.SeatServiceStub seatServiceAsync;

    public List<EventResponse> listEvents() {
        try {
            return seatService
                    .withDeadline(Deadline.after(3, TimeUnit.SECONDS))
                    .listEvents(ListEventsRequest.getDefaultInstance())
                    .getEventsList().stream()
                    .map(event -> new EventResponse(event.getEventId(), event.getName()))
                    .toList();
        } catch (StatusRuntimeException exception) {
            throw SeatHoldClient.mapSeatServiceFailure(exception);
        }
    }

    public List<SeatResponse> listSeats(long eventId) {
        try {
            return seatService
                    .withDeadline(Deadline.after(3, TimeUnit.SECONDS))
                    .listSeats(ListSeatsRequest.newBuilder().setEventId(eventId).build())
                    .getSeatsList().stream()
                    .map(seat -> new SeatResponse(
                            seat.getSeatId(),
                            seat.getSeatLabel(),
                            new BigDecimal(seat.getPrice()),
                            statusName(seat.getStatus())))
                    .toList();
        } catch (StatusRuntimeException exception) {
            throw SeatHoldClient.mapSeatServiceFailure(exception);
        }
    }

    public SseEmitter watchAvailability(long eventId) {
        SseEmitter emitter = new SseEmitter(STREAM_DURATION.toMillis());
        Context.CancellableContext grpcContext = Context.current().withCancellation();
        emitter.onCompletion(() -> grpcContext.cancel(null));
        emitter.onTimeout(emitter::complete);
        emitter.onError(grpcContext::cancel);

        WatchAvailabilityRequest request =
                WatchAvailabilityRequest.newBuilder().setEventId(eventId).build();
        grpcContext.run(() -> seatServiceAsync.watchAvailability(request, new StreamObserver<AvailabilityUpdate>() {
            @Override
            public void onNext(AvailabilityUpdate update) {
                try {
                    emitter.send(SseEmitter.event().name("seat").data(
                            new SeatAvailabilityEvent(
                                    update.getSeatId(),
                                    update.getSeatLabel(),
                                    statusName(update.getStatus())),
                            MediaType.APPLICATION_JSON));
                } catch (IOException | IllegalStateException exception) {
                    // Le navigateur est parti : on arrete le flux gRPC.
                    grpcContext.cancel(exception);
                }
            }

            @Override
            public void onError(Throwable throwable) {
                // Le navigateur (EventSource) se reconnecte tout seul.
                emitter.complete();
            }

            @Override
            public void onCompleted() {
                emitter.complete();
            }
        }));
        return emitter;
    }

    private static String statusName(SeatStatus status) {
        return status == SeatStatus.SEAT_STATUS_AVAILABLE ? "AVAILABLE" : "HELD";
    }
}
