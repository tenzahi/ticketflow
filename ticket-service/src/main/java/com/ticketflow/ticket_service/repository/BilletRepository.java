package com.ticketflow.ticket_service.repository;

import com.ticketflow.ticket_service.entity.Billet;
import com.ticketflow.ticket_service.entity.BilletStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BilletRepository extends JpaRepository<Billet, Long> {
    List<Billet> findAllByOrderByIdAsc();

    boolean existsBySpectateur_IdAndStatutNot(Long spectateurId, BilletStatus statut);

    void deleteAllBySpectateur_Id(Long spectateurId);

    List<Billet> findAllBySpectateur_IdOrderByIdAsc(Long spectateurId);
}
