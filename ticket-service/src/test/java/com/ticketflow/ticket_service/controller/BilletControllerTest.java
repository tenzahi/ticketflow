package com.ticketflow.ticket_service.controller;

import com.ticketflow.ticket_service.dto.BilletResponse;
import com.ticketflow.ticket_service.service.BilletService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class BilletControllerTest {

    private final BilletService billetService = mock(BilletService.class);
    private final BilletController controller = new BilletController(billetService);

    private final BilletResponse paye = billet(1L, "PAYE");
    private final BilletResponse enAttente = billet(2L, "PAIEMENT_EN_ATTENTE");

    @Test
    void returnsEveryTicketWithoutStatusFilter() {
        when(billetService.findBySpectateur(3L)).thenReturn(List.of(paye, enAttente));

        assertEquals(List.of(paye, enAttente), controller.findAll(3L, null));
    }

    @Test
    void keepsOnlyTicketsWithTheRequestedStatus() {
        when(billetService.findBySpectateur(3L)).thenReturn(List.of(paye, enAttente));
        when(billetService.findAll()).thenReturn(List.of(paye, enAttente));

        assertEquals(List.of(paye), controller.findAll(3L, "PAYE"));
        assertEquals(List.of(enAttente), controller.findAll(null, "PAIEMENT_EN_ATTENTE"));
        assertEquals(List.of(), controller.findAll(3L, "ANNULE"));
    }

    @Test
    void rejectsAnUnknownStatusWithAClearMessage() {
        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> controller.findAll(3L, "XYZ"));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertTrue(exception.getReason().contains("Statut inconnu : XYZ"));
    }

    private static BilletResponse billet(Long id, String statut) {
        return new BilletResponse(id, 3L, 2L, id, new BigDecimal("50.00"), "TND", statut, null, Instant.EPOCH);
    }
}
