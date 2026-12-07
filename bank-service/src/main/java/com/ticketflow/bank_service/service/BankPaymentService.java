package com.ticketflow.bank_service.service;

import com.ticketflow.bank_service.entity.BankTransactionRecord;
import com.ticketflow.bank_service.repository.BankTransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

@Service
public class BankPaymentService {

    private final BankTransactionRepository transactionRepository;

    public BankPaymentService(BankTransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    @Transactional
    public BankTransaction authorize(String paymentId, BigDecimal amount, String currency) {
        validate(paymentId, amount, currency);
        return transactionRepository.findByPaymentIdAndOperation(paymentId, BankOperation.AUTHORIZE)
                .map(existing -> {
                    verifySameRequest(paymentId, amount, currency, existing);
                    return existing.toTransaction();
                })
                .orElseGet(() -> save(paymentId, BankOperation.AUTHORIZE, amount, currency,
                        new BankTransaction("TX-" + UUID.randomUUID(), "Paiement autorisé")));
    }

    @Transactional
    public BankTransaction refund(String paymentId, BigDecimal amount, String currency) {
        validate(paymentId, amount, currency);
        BankTransactionRecord authorization = transactionRepository
                .findByPaymentIdAndOperation(paymentId, BankOperation.AUTHORIZE)
                .orElseThrow(() -> new IllegalArgumentException("Aucun paiement autorisé pour cet identifiant"));
        verifySameRequest(paymentId, amount, currency, authorization);
        return transactionRepository.findByPaymentIdAndOperation(paymentId, BankOperation.REFUND)
                .map(existing -> {
                    verifySameRequest(paymentId, amount, currency, existing);
                    return existing.toTransaction();
                })
                .orElseGet(() -> save(paymentId, BankOperation.REFUND, amount, currency,
                        new BankTransaction("REF-" + UUID.randomUUID(), "Remboursement effectué")));
    }

    private BankTransaction save(
            String paymentId,
            BankOperation operation,
            BigDecimal amount,
            String currency,
            BankTransaction transaction) {
        return transactionRepository.save(new BankTransactionRecord(
                paymentId, operation, amount, currency, transaction)).toTransaction();
    }

    private void validate(String paymentId, BigDecimal amount, String currency) {
        if (paymentId == null || paymentId.isBlank()) {
            throw new IllegalArgumentException("L'identifiant de paiement est obligatoire");
        }
        if (amount == null || amount.signum() <= 0) {
            throw new IllegalArgumentException("Le montant doit être supérieur à zéro");
        }
        if (currency == null || !currency.matches("[A-Z]{3}")) {
            throw new IllegalArgumentException("La devise doit être un code majuscule à trois lettres");
        }
    }

    private void verifySameRequest(
            String paymentId, BigDecimal amount, String currency, BankTransactionRecord existing) {
        if (amount.compareTo(existing.getAmount()) != 0 || !currency.equals(existing.getCurrency())) {
            throw new IllegalArgumentException(
                    "L'identifiant de paiement est déjà associé à un montant ou une devise différente: " + paymentId);
        }
    }
}