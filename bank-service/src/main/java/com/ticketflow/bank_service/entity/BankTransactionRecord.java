package com.ticketflow.bank_service.entity;

import com.ticketflow.bank_service.service.BankOperation;
import com.ticketflow.bank_service.service.BankTransaction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.math.BigDecimal;

@Entity
@Table(name = "bank_transactions", uniqueConstraints = @UniqueConstraint(
        name = "uk_bank_transaction_payment_operation",
        columnNames = {"payment_id", "operation"}))
public class BankTransactionRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "payment_id", nullable = false)
    private String paymentId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private BankOperation operation;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, length = 3)
    private String currency;

    @Column(name = "transaction_id", nullable = false, unique = true)
    private String transactionId;

    @Column(nullable = false)
    private String message;

    protected BankTransactionRecord() {
    }

    public BankTransactionRecord(
            String paymentId,
            BankOperation operation,
            BigDecimal amount,
            String currency,
            BankTransaction transaction) {
        this.paymentId = paymentId;
        this.operation = operation;
        this.amount = amount;
        this.currency = currency;
        this.transactionId = transaction.transactionId();
        this.message = transaction.message();
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public String getCurrency() {
        return currency;
    }

    public BankTransaction toTransaction() {
        return new BankTransaction(transactionId, message);
    }
}
