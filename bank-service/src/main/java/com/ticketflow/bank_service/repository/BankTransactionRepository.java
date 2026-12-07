package com.ticketflow.bank_service.repository;

import com.ticketflow.bank_service.entity.BankTransactionRecord;
import com.ticketflow.bank_service.service.BankOperation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface BankTransactionRepository extends JpaRepository<BankTransactionRecord, Long> {
    Optional<BankTransactionRecord> findByPaymentIdAndOperation(String paymentId, BankOperation operation);
}
