package com.ticketflow.seat_service.service;

import java.math.BigDecimal;

public record HeldSeat(boolean held, BigDecimal price) {
}
