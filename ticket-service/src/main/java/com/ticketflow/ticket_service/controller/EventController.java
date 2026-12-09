package com.ticketflow.ticket_service.controller;

import com.ticketflow.ticket_service.dto.EventResponse;
import com.ticketflow.ticket_service.dto.SeatResponse;
import com.ticketflow.ticket_service.service.EventCatalogClient;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;

@RestController
@RequestMapping("/api/v1/events")
public class EventController {

    private final EventCatalogClient eventCatalogClient;

    public EventController(EventCatalogClient eventCatalogClient) {
        this.eventCatalogClient = eventCatalogClient;
    }

    @GetMapping
    public List<EventResponse> listEvents() {
        return eventCatalogClient.listEvents();
    }

    @GetMapping("/{eventId}/seats")
    public List<SeatResponse> listSeats(@PathVariable("eventId") long eventId) {
        return eventCatalogClient.listSeats(eventId);
    }

    @GetMapping(value = "/{eventId}/availability", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter watchAvailability(@PathVariable("eventId") long eventId) {
        return eventCatalogClient.watchAvailability(eventId);
    }
}
