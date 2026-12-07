package com.ticketflow.bank_service;

import com.ticketflow.bank_service.repository.BankTransactionRepository;
import com.ticketflow.bank_service.service.BankPaymentService;
import com.ticketflow.bank_service.service.BankTransaction;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
class BankPaymentServiceTest {

    @Autowired
    private BankPaymentService service;

    @Autowired
    private BankTransactionRepository transactionRepository;

    @BeforeEach
    void clearTransactions() {
        transactionRepository.deleteAll();
    }

    @Test
    void repeatedAuthorizationReturnsPersistedTransaction() {
        BankTransaction first = service.authorize("ticket-1", new BigDecimal("50.00"), "TND");
        BankTransaction retry = new BankPaymentService(transactionRepository)
                .authorize("ticket-1", new BigDecimal("50.00"), "TND");

        assertEquals(first, retry);
    }

    @Test
    void preventsReusingPaymentIdWithDifferentAmount() {
        service.authorize("ticket-1", new BigDecimal("50.00"), "TND");

        assertThrows(IllegalArgumentException.class,
                () -> service.authorize("ticket-1", new BigDecimal("60.00"), "TND"));
    }

    @Test
    void repeatedRefundWithSamePaymentIdReturnsSameTransaction() {
        service.authorize("ticket-1", new BigDecimal("50.00"), "TND");

        BankTransaction first = service.refund("ticket-1", new BigDecimal("50.00"), "TND");
        BankTransaction retry = new BankPaymentService(transactionRepository)
                .refund("ticket-1", new BigDecimal("50.00"), "TND");

        assertEquals(first, retry);
    }
}
