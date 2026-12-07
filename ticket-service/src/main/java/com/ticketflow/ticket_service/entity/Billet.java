package com.ticketflow.ticket_service.entity;

import com.ticketflow.ticket_service.entity.Spectateur;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "billets")
public class Billet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "spectateur_id", nullable = false)
    private Spectateur spectateur;

    @Column(name = "event_id", nullable = false)
    private Long eventId;

    @Column(name = "seat_id", nullable = false)
    private Long seatId;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal montant;

    @Column(nullable = false, length = 3)
    private String devise;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BilletStatus statut;

    @Column(name = "transaction_id")
    private String transactionId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    private Long version;

    protected Billet() {
    }

    public Billet(
            Spectateur spectateur,
            Long eventId,
            Long seatId,
            BigDecimal montant,
            String devise) {
        this.spectateur = spectateur;
        this.eventId = eventId;
        this.seatId = seatId;
        this.montant = montant;
        this.devise = devise;
        this.statut = BilletStatus.PAIEMENT_EN_ATTENTE;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public Spectateur getSpectateur() {
        return spectateur;
    }

    public Long getEventId() {
        return eventId;
    }

    public Long getSeatId() {
        return seatId;
    }

    public BigDecimal getMontant() {
        return montant;
    }

    public String getDevise() {
        return devise;
    }

    public BilletStatus getStatut() {
        return statut;
    }

    public void setStatut(BilletStatus statut) {
        this.statut = statut;
    }

    public String getTransactionId() {
        return transactionId;
    }

    public void setTransactionId(String transactionId) {
        this.transactionId = transactionId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public String getPaymentId() {
        if (id == null) {
            throw new IllegalStateException("Ticket must be persisted before payment");
        }
        return "ticket-" + id;
    }
}
