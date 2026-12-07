package com.ticketflow.ticket_service.dto;

import com.ticketflow.ticket_service.entity.Billet;

import java.math.BigDecimal;
import java.time.Instant;

public record BilletResponse(
        Long id,
        Long spectateurId,
        Long eventId,
        Long seatId,
        BigDecimal montant,
        String devise,
        String statut,
        String transactionId,
        Instant createdAt) {

    public static BilletResponse from(Billet billet) {
        return new BilletResponse(
                billet.getId(),
                billet.getSpectateur().getId(),
                billet.getEventId(),
                billet.getSeatId(),
                billet.getMontant(),
                billet.getDevise(),
                billet.getStatut().name(),
                billet.getTransactionId(),
                billet.getCreatedAt());
    }
}
