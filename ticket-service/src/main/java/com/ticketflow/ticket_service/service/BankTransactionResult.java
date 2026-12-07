package com.ticketflow.ticket_service.service;

public record BankTransactionResult(
        boolean available, boolean success, String transactionId, String message) {
}
