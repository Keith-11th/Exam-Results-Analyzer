package com.examanalyzer.backend;

import jakarta.persistence.*;

@Entity
@Table(
        name = "students",
        uniqueConstraints = @UniqueConstraint(columnNames = {"owner_email", "class_name", "learner_id"})
)
public class StudentEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "owner_email", nullable = false)
    private String ownerEmail;

    @Column(name = "class_name", nullable = false)
    private String className;

    @Column(name = "learner_id", nullable = false)
    private String learnerId;

    @Column(nullable = false)
    private String name;

    public StudentEntity() {}

    public Long getId() { return id; }
    public String getOwnerEmail() { return ownerEmail; }
    public void setOwnerEmail(String ownerEmail) { this.ownerEmail = ownerEmail; }
    public String getClassName() { return className; }
    public void setClassName(String className) { this.className = className; }
    public String getLearnerId() { return learnerId; }
    public void setLearnerId(String learnerId) { this.learnerId = learnerId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
}
