package com.ticketflow.ticket_service.service;

import com.ticketflow.ticket_service.dto.AchatBilletRequest;
import com.ticketflow.ticket_service.dto.BilletResponse;
import com.ticketflow.ticket_service.entity.Billet;
import com.ticketflow.ticket_service.entity.BilletStatus;
import com.ticketflow.ticket_service.entity.Spectateur;
import com.ticketflow.ticket_service.repository.BilletRepository;
import com.ticketflow.ticket_service.repository.SpectateurRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class BilletService {

    private final BilletRepository billetRepository;
    private final SpectateurRepository spectateurRepository;
    private final SeatHoldClient seatHoldClient;
    private final BankPaymentClient bankPaymentClient;
    private final String currency;

    public BilletService(
            BilletRepository billetRepository,
            SpectateurRepository spectateurRepository,
            SeatHoldClient seatHoldClient,
            BankPaymentClient bankPaymentClient,
            @Value("${ticketflow.payment.currency:TND}") String currency) {
        this.billetRepository = billetRepository;
        this.spectateurRepository = spectateurRepository;
        this.seatHoldClient = seatHoldClient;
        this.bankPaymentClient = bankPaymentClient;
        this.currency = currency;
    }

    public PurchaseResult purchase(AchatBilletRequest request) {
        Spectateur spectateur = spectateurRepository.findById(request.spectateurId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Spectateur introuvable : " + request.spectateurId()));

        SeatHoldClient.HeldSeat heldSeat = seatHoldClient.holdSeat(request.eventId(), request.seatId());
        if (!heldSeat.held()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette place est déjà prise.");
        }
        if (heldSeat.price() == null || heldSeat.price().signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Le service des places a renvoyé un prix invalide.");
        }

        Billet billet;
        try {
            billet = billetRepository.save(new Billet(
                    spectateur, request.eventId(), request.seatId(), heldSeat.price(), currency));
        } catch (DataAccessException exception) {
            try {
                seatHoldClient.releaseSeat(request.eventId(), request.seatId());
            } catch (ResponseStatusException releaseException) {
                exception.addSuppressed(releaseException);
            }
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE, "Le billet n'a pas pu être enregistré. La place a été libérée.", exception);
        }
        return authorizePayment(billet);
    }

    @Transactional(readOnly = true)
    public List<BilletResponse> findAll() {
        return billetRepository.findAllByOrderByIdAsc().stream()
                .map(BilletResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BilletResponse> findBySpectateur(Long spectateurId) {
        return billetRepository.findAllBySpectateur_IdOrderByIdAsc(spectateurId).stream()
                .map(BilletResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public BilletResponse findById(Long id) {
        return BilletResponse.from(findBillet(id));
    }

    public PurchaseResult retryPayment(Long id) {
        Billet billet = findBillet(id);
        if (billet.getStatut() != BilletStatus.PAIEMENT_EN_ATTENTE) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Seul un billet en attente de paiement peut être relancé.");
        }
        return authorizePayment(billet);
    }

    public CancellationResult cancel(Long id) {
        Billet billet = findBillet(id);
        if (billet.getStatut() == BilletStatus.ANNULE) {
            return new CancellationResult(BilletResponse.from(billet), false);
        }

        if (billet.getStatut() == BilletStatus.PAIEMENT_EN_ATTENTE) {
            BankTransactionResult authorization =
                    bankPaymentClient.authorize(billet.getPaymentId(), billet.getMontant());
            if (!authorization.available()) {
                return new CancellationResult(BilletResponse.from(billet), true);
            }
            if (authorization.success()) {
                billet.setStatut(BilletStatus.PAYE);
                billet.setTransactionId(authorization.transactionId());
                billet = billetRepository.save(billet);
            } else {
                seatHoldClient.releaseSeat(billet.getEventId(), billet.getSeatId());
                billet.setStatut(BilletStatus.ANNULE);
                return new CancellationResult(
                        BilletResponse.from(billetRepository.save(billet)), false);
            }
        }

        if (billet.getStatut() == BilletStatus.PAYE
                || billet.getStatut() == BilletStatus.REMBOURSEMENT_EN_ATTENTE) {
            BankTransactionResult refund =
                    bankPaymentClient.refund(billet.getPaymentId(), billet.getMontant());
            if (!refund.available() || !refund.success()) {
                billet.setStatut(BilletStatus.REMBOURSEMENT_EN_ATTENTE);
                return new CancellationResult(
                        BilletResponse.from(billetRepository.save(billet)), true);
            }
        }

        seatHoldClient.releaseSeat(billet.getEventId(), billet.getSeatId());
        billet.setStatut(BilletStatus.ANNULE);
        return new CancellationResult(BilletResponse.from(billetRepository.save(billet)), false);
    }

    private PurchaseResult authorizePayment(Billet billet) {
        BankTransactionResult authorization =
                bankPaymentClient.authorize(billet.getPaymentId(), billet.getMontant());
        if (authorization.available() && authorization.success()) {
            billet.setStatut(BilletStatus.PAYE);
            billet.setTransactionId(authorization.transactionId());
            billet = billetRepository.save(billet);
        }
        return new PurchaseResult(
                BilletResponse.from(billet), billet.getStatut() == BilletStatus.PAIEMENT_EN_ATTENTE);
    }

    private Billet findBillet(Long id) {
        return billetRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Billet introuvable : " + id));
    }
}
