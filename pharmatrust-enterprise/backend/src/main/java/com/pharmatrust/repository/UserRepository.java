package com.pharmatrust.repository;

import com.pharmatrust.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    List<User> findAllByOrganisationId(UUID organisationId);

    @Modifying
    @Query("UPDATE User u SET u.isActive = false WHERE u.organisation.id = :orgId")
    void deactivateByOrganisationId(UUID orgId);
}
