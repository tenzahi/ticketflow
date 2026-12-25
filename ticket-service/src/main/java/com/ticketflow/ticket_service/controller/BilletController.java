package com.ticketflow.ticket_service.controller;

import com.ticketflow.ticket_service.dto.AchatBilletRequest;
import com.ticketflow.ticket_service.dto.BilletResponse;
import com.ticketflow.ticket_service.entity.BilletStatus;
import com.ticketflow.ticket_service.service.BilletService;
import com.ticketflow.ticket_service.service.CancellationResult;
import com.ticketflow.ticket_service.service.PurchaseResult;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.List;

@RestController
@RequestMapping("/api/v1/billets")
public class BilletController {

    private final BilletService billetService;

    public BilletController(BilletService billetService) {
        this.billetService = billetService;
    }

    /** Tous les billets, filtrés au choix : GET /api/v1/billets?spectateurId=...&statut=PAYE */
    @GetMapping
    public List<BilletResponse> findAll(
            @RequestParam(name = "spectateurId", required = false) Long spectateurId,
            @RequestParam(name = "statut", required = false) String statut) {
        if (statut != null) {
            verifierStatut(statut);
        }
        List<BilletResponse> billets =
                spectateurId != null ? billetService.findBySpectateur(spectateurId) : billetService.findAll();
        return statut == null ? billets : billets.stream().filter(b -> b.statut().equals(statut)).toList();
    }

    private static void verifierStatut(String statut) {
        List<String> connus = Arrays.stream(BilletStatus.values()).map(Enum::name).toList();
        if (!connus.contains(statut)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Statut inconnu : " + statut + ". Statuts possibles : " + String.join(", ", connus) + ".");
        }
    }

    @GetMapping("/{id}")
    public BilletResponse findById(@PathVariable Long id) {
        return billetService.findById(id);
    }

    @PostMapping
    public ResponseEntity<BilletResponse> purchase(@Valid @RequestBody AchatBilletRequest request) {
        PurchaseResult result = billetService.purchase(request);
        return ResponseEntity.status(result.pending() ? HttpStatus.ACCEPTED : HttpStatus.CREATED)
                .body(result.billet());
    }

    @PutMapping("/{id}")
    public ResponseEntity<BilletResponse> retryPayment(@PathVariable Long id) {
        PurchaseResult result = billetService.retryPayment(id);
        return ResponseEntity.status(result.pending() ? HttpStatus.ACCEPTED : HttpStatus.OK)
                .body(result.billet());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<BilletResponse> cancel(@PathVariable Long id) {
        CancellationResult result = billetService.cancel(id);
        if (result.pending()) {
            return ResponseEntity.accepted().body(result.billet());
        }
        return ResponseEntity.noContent().build();
    }
}
