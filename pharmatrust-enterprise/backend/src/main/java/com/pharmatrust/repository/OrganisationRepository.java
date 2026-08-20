package com.pharmatrust.repository;

import com.pharmatrust.model.Organisation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface OrganisationRepository extends JpaRepository<Organisation, UUID> {
    Optional<Organisation> findByMspId(String mspId);
    List<Organisation> findByStatus(Organisation.OrgStatus status);
    boolean existsByMspId(String mspId);
}
