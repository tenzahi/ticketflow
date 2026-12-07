package com.ticketflow.ticket_service.service;

import com.ticketflow.ticket_service.dto.BilletResponse;

public record PurchaseResult(BilletResponse billet, boolean pending) {
}
