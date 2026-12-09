package com.ticketflow.ticket_service.service;

import com.ticketflow.ticket_service.entity.BilletStatus;
import com.ticketflow.ticket_service.entity.Spectateur;
import com.ticketflow.ticket_service.repository.BilletRepository;
import com.ticketflow.ticket_service.repository.SpectateurRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class SpectateurService {

    private final SpectateurRepository repository;
    private final BilletRepository billetRepository;

    public SpectateurService(SpectateurRepository repository, BilletRepository billetRepository) {
        this.repository = repository;
        this.billetRepository = billetRepository;
    }

    public List<Spectateur> findAll() {
        return repository.findAll();
    }

    /** Recherche par email (sans tenir compte des majuscules) : liste vide si personne. */
    public List<Spectateur> findByEmail(String email) {
        return repository.findAllByEmailIgnoreCase(email.trim());
    }

    public Spectateur findById(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Spectateur introuvable : " + id));
    }

    public Spectateur create(Spectateur spectateur) {
        if (repository.existsByEmail(spectateur.getEmail())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email déjà utilisé : " + spectateur.getEmail());
        }
        spectateur.setId(null);
        return repository.save(spectateur);
    }

    public Spectateur update(Long id, Spectateur data) {
        Spectateur existant = findById(id);
        if (!existant.getEmail().equals(data.getEmail()) && repository.existsByEmail(data.getEmail())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email déjà utilisé : " + data.getEmail());
        }
        existant.setNom(data.getNom());
        existant.setPrenom(data.getPrenom());
        existant.setEmail(data.getEmail());
        return repository.save(existant);
    }

    /**
     * Supprime un spectateur.
     * Refuse s'il a un billet paye ou en attente (place bloquee, argent encaisse ou remboursement en cours).
     * Ses billets annules partent avec lui : la place est deja liberee et le paiement rembourse.
     */
    @Transactional
    public void delete(Long id) {
        Spectateur spectateur = findById(id);
        if (billetRepository.existsBySpectateur_IdAndStatutNot(id, BilletStatus.ANNULE)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Ce spectateur a un billet payé ou en attente : annulez-le avant de supprimer le compte.");
        }
        billetRepository.deleteAllBySpectateur_Id(id);
        billetRepository.flush();
        repository.delete(spectateur);
    }
}
