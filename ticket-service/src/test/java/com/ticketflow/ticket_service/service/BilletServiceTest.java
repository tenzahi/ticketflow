package com.ticketflow.ticket_service.service;

import com.ticketflow.ticket_service.dto.AchatBilletRequest;
import com.ticketflow.ticket_service.entity.Billet;
import com.ticketflow.ticket_service.entity.BilletStatus;
import com.ticketflow.ticket_service.entity.Spectateur;
import com.ticketflow.ticket_service.repository.BilletRepository;
import com.ticketflow.ticket_service.repository.SpectateurRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BilletServiceTest {

    private final BilletRepository billetRepository = mock(BilletRepository.class);
    private final SpectateurRepository spectateurRepository = mock(SpectateurRepository.class);
    private final SeatHoldClient seatHoldClient = mock(SeatHoldClient.class);
    private final BankPaymentClient bankPaymentClient = mock(BankPaymentClient.class);
    private final Spectateur spectateur = new Spectateur();
    private BilletService service;

    @BeforeEach
    void setUp() {
        spectateur.setId(8L);
        service = new BilletService(
                billetRepository, spectateurRepository, seatHoldClient, bankPaymentClient, "TND");
        when(spectateurRepository.findById(8L)).thenReturn(Optional.of(spectateur));
        when(seatHoldClient.holdSeat(3L, 4L))
                .thenReturn(new SeatHoldClient.HeldSeat(true, new BigDecimal("72.50")));
        when(billetRepository.save(any(Billet.class))).thenAnswer(invocation -> {
            Billet billet = invocation.getArgument(0);
            ReflectionTestUtils.setField(billet, "id", 11L);
            return billet;
        });
    }

    @Test
    void purchasesSeatUsingAuthoritativePriceAndStoresBankTransaction() {
        when(bankPaymentClient.authorize("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(true, true, "TX-1", "approved"));

        PurchaseResult result = service.purchase(new AchatBilletRequest(8L, 3L, 4L));

        assertFalse(result.pending());
        assertEquals("PAYE", result.billet().statut());
        assertEquals(new BigDecimal("72.50"), result.billet().montant());
        assertEquals("TX-1", result.billet().transactionId());
        verify(seatHoldClient).holdSeat(3L, 4L);
    }

    @Test
    void keepsTicketPendingWhenBankIsUnavailable() {
        when(bankPaymentClient.authorize("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(false, false, null, "unavailable"));

        PurchaseResult result = service.purchase(new AchatBilletRequest(8L, 3L, 4L));

        assertTrue(result.pending());
        assertEquals(BilletStatus.PAIEMENT_EN_ATTENTE.name(), result.billet().statut());
        verify(seatHoldClient, never()).releaseSeat(3L, 4L);
    }

    @Test
    void returnsConflictWhenSeatCannotBeHeld() {
        when(seatHoldClient.holdSeat(3L, 4L))
                .thenReturn(new SeatHoldClient.HeldSeat(false, null));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> service.purchase(new AchatBilletRequest(8L, 3L, 4L)));

        assertEquals(409, exception.getStatusCode().value());
    }

    @Test
    void rejectsPurchaseForUnknownSpectatorBeforeHoldingSeat() {
        when(spectateurRepository.findById(99L)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> service.purchase(new AchatBilletRequest(99L, 3L, 4L)));

        assertEquals(404, exception.getStatusCode().value());
        verify(seatHoldClient, never()).holdSeat(3L, 4L);
    }

    @Test
    void retriesPendingPaymentAndMarksTicketPaid() {
        Billet billet = new Billet(spectateur, 3L, 4L, new BigDecimal("72.50"), "TND");
        ReflectionTestUtils.setField(billet, "id", 11L);
        when(billetRepository.findById(11L)).thenReturn(Optional.of(billet));
        when(bankPaymentClient.authorize("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(true, true, "TX-2", "approved"));

        PurchaseResult result = service.retryPayment(11L);

        assertFalse(result.pending());
        assertEquals(BilletStatus.PAYE.name(), result.billet().statut());
        assertEquals("TX-2", result.billet().transactionId());
    }

    @Test
    void rejectsRetryForUnknownTicket() {
        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.retryPayment(99L));

        assertEquals(404, exception.getStatusCode().value());
    }

    @Test
    void cancelsPaidTicketOnlyAfterRefundAndSeatRelease() {
        Billet billet = new Billet(spectateur, 3L, 4L, new BigDecimal("72.50"), "TND");
        ReflectionTestUtils.setField(billet, "id", 11L);
        billet.setStatut(BilletStatus.PAYE);
        when(billetRepository.findById(11L)).thenReturn(Optional.of(billet));
        when(bankPaymentClient.refund("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(true, true, "REF-1", "refunded"));
        when(seatHoldClient.releaseSeat(3L, 4L)).thenReturn(true);

        CancellationResult result = service.cancel(11L);

        assertFalse(result.pending());
        assertEquals(BilletStatus.ANNULE.name(), result.billet().statut());
        verify(seatHoldClient).releaseSeat(3L, 4L);
    }

    @Test
    void keepsPaidTicketAndSeatWhenRefundIsPending() {
        Billet billet = new Billet(spectateur, 3L, 4L, new BigDecimal("72.50"), "TND");
        ReflectionTestUtils.setField(billet, "id", 11L);
        billet.setStatut(BilletStatus.PAYE);
        when(billetRepository.findById(11L)).thenReturn(Optional.of(billet));
        when(bankPaymentClient.refund("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(false, false, null, "unavailable"));

        CancellationResult result = service.cancel(11L);

        assertTrue(result.pending());
        assertEquals(BilletStatus.REMBOURSEMENT_EN_ATTENTE.name(), result.billet().statut());
        verify(seatHoldClient, never()).releaseSeat(3L, 4L);
    }

    @Test
    void cancelsPendingTicketAfterReconcilingAuthorizationAndRefund() {
        Billet billet = new Billet(spectateur, 3L, 4L, new BigDecimal("72.50"), "TND");
        ReflectionTestUtils.setField(billet, "id", 11L);
        when(billetRepository.findById(11L)).thenReturn(Optional.of(billet));
        when(bankPaymentClient.authorize("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(true, true, "TX-2", "approved"));
        when(bankPaymentClient.refund("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(true, true, "REF-2", "refunded"));
        when(seatHoldClient.releaseSeat(3L, 4L)).thenReturn(true);

        CancellationResult result = service.cancel(11L);

        assertFalse(result.pending());
        assertEquals(BilletStatus.ANNULE.name(), result.billet().statut());
        verify(seatHoldClient).releaseSeat(3L, 4L);
    }

    @Test
    void keepsPendingCancellationWhenAuthorizationCannotBeReconciled() {
        Billet billet = new Billet(spectateur, 3L, 4L, new BigDecimal("72.50"), "TND");
        ReflectionTestUtils.setField(billet, "id", 11L);
        when(billetRepository.findById(11L)).thenReturn(Optional.of(billet));
        when(bankPaymentClient.authorize("ticket-11", new BigDecimal("72.50")))
                .thenReturn(new BankTransactionResult(false, false, null, "unavailable"));

        CancellationResult result = service.cancel(11L);

        assertTrue(result.pending());
        assertEquals(BilletStatus.PAIEMENT_EN_ATTENTE.name(), result.billet().statut());
        verify(seatHoldClient, never()).releaseSeat(3L, 4L);
    }
}
