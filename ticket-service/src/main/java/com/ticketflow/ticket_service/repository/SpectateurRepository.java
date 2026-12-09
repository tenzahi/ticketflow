package com.ticketflow.ticket_service.repository;

import com.ticketflow.ticket_service.entity.Spectateur;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SpectateurRepository extends JpaRepository<Spectateur, Long> {
    boolean existsByEmail(String email);

    List<Spectateur> findAllByEmailIgnoreCase(String email);
}
