package com.ticketflow.ticket_service.service;

import com.ticketflow.ticket_service.dto.BilletResponse;

public record CancellationResult(BilletResponse billet, boolean pending) {
}
