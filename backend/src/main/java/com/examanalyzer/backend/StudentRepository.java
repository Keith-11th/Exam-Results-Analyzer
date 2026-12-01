package com.examanalyzer.backend;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentRepository extends JpaRepository<StudentEntity, Long> {

    List<StudentEntity> findByOwnerEmail(String ownerEmail);

    List<StudentEntity> findByOwnerEmailAndClassName(String ownerEmail, String className);

    Optional<StudentEntity> findByOwnerEmailAndClassNameAndLearnerId(
            String ownerEmail, String className, String learnerId);

    void deleteByOwnerEmailAndClassNameAndLearnerId(
            String ownerEmail, String className, String learnerId);
}
