package com.pharmatrust.repository;

import com.pharmatrust.model.QrToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface QrTokenRepository extends JpaRepository<QrToken, UUID> {
    Optional<QrToken> findByToken(String token);
    boolean existsByTokenAndTokenType(String token, QrToken.TokenType type);
    boolean existsByBatchIdAndTokenType(UUID batchId, QrToken.TokenType type);
    List<QrToken> findByParentTokenId(UUID parentTokenId);

    @Query("SELECT q FROM QrToken q WHERE q.batch.id = :batchId AND q.tokenType = 'MASTER'")
    Optional<QrToken> findMasterByBatchId(@Param("batchId") UUID batchId);

    // Walk ancestry: returns all ancestors of a given token (self-referential CTE via native query)
    @Query(value = """
        WITH RECURSIVE ancestry AS (
            SELECT id, token, token_type, parent_token_id, batch_id, quantity, owner_msp, created_at, 0 AS depth
            FROM qr_tokens WHERE id = :tokenId
            UNION ALL
            SELECT p.id, p.token, p.token_type, p.parent_token_id, p.batch_id, p.quantity, p.owner_msp, p.created_at, a.depth + 1
            FROM qr_tokens p INNER JOIN ancestry a ON a.parent_token_id = p.id
        )
        SELECT * FROM ancestry ORDER BY depth DESC
        """, nativeQuery = true)
    List<Object[]> findAncestryChain(@Param("tokenId") UUID tokenId);
}
