package com.examanalyzer.backend;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface MarkRepository extends JpaRepository<MarkEntity, Long> {

    List<MarkEntity> findByOwnerEmail(String ownerEmail);

    List<MarkEntity> findByOwnerEmailAndClassName(String ownerEmail, String className);

    List<MarkEntity> findByOwnerEmailAndClassNameAndLearnerId(
            String ownerEmail, String className, String learnerId);

    Optional<MarkEntity> findByOwnerEmailAndClassNameAndLearnerIdAndSubjectIgnoreCase(
            String ownerEmail, String className, String learnerId, String subject);

    void deleteByOwnerEmailAndClassNameAndLearnerId(
            String ownerEmail, String className, String learnerId);
}
