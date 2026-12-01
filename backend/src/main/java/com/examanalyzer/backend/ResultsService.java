package com.examanalyzer.backend;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ResultsService {

    public static final List<String> YEARS = List.of(
            "Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6", "Year 7");

    public static final List<String> COMPULSORY_SUBJECTS = List.of(
            "Mathematics", "English", "Social Studies", "Science");

    private static final Pattern TRAILING_DIGITS = Pattern.compile("(\\d+)$");

    public record YearSummary(String year, int learners) {}

    private final MarkRepository repo;
    private final StudentRepository students;

    public ResultsService(MarkRepository repo, StudentRepository students) {
        this.repo = repo;
        this.students = students;
    }

    public static boolean isValidYear(String year) {
        return year != null && YEARS.contains(year.trim());
    }

    public static Optional<String> canonicalSubject(String subject) {
        if (subject == null) return Optional.empty();
        String trimmed = subject.trim();
        return COMPULSORY_SUBJECTS.stream()
                .filter(s -> s.equalsIgnoreCase(trimmed))
                .findFirst();
    }

    public String nextLearnerId(String owner, String year) {
        String cleanYear = year.trim();
        String prefix = "Y" + cleanYear.replace("Year ", "") + "-";

        Set<String> existingIds = new HashSet<>();
        for (StudentEntity s : students.findByOwnerEmailAndClassName(owner, cleanYear)) {
            existingIds.add(s.getLearnerId());
        }
        for (MarkEntity m : repo.findByOwnerEmailAndClassName(owner, cleanYear)) {
            existingIds.add(m.getLearnerId());
        }

        int maxSeq = 0;
        for (String id : existingIds) {
            Matcher matcher = TRAILING_DIGITS.matcher(id);
            if (matcher.find()) {
                try {
                    int n = Integer.parseInt(matcher.group(1));
                    if (n > maxSeq) maxSeq = n;
                } catch (NumberFormatException ignored) {
                    // ignore unusually large numbers
                }
            }
        }
        return String.format("%s%03d", prefix, maxSeq + 1);
    }

    private void upsertStudent(String owner, String year, String learnerId, String name) {
        StudentEntity student = students
                .findByOwnerEmailAndClassNameAndLearnerId(owner, year, learnerId)
                .orElseGet(StudentEntity::new);
        student.setOwnerEmail(owner);
        student.setClassName(year);
        student.setLearnerId(learnerId);
        student.setName(name);
        students.save(student);
    }

    @Transactional
    public void addMark(String owner, Mark mark) {
        String year = mark.className().trim();
        String learnerId = (mark.learnerId() == null || mark.learnerId().isBlank())
                ? nextLearnerId(owner, year)
                : mark.learnerId().trim();
        String name = mark.name().trim();
        String subject = canonicalSubject(mark.subject()).orElse(mark.subject().trim());

        upsertStudent(owner, year, learnerId, name);

        MarkEntity e = repo
                .findByOwnerEmailAndClassNameAndLearnerIdAndSubjectIgnoreCase(owner, year, learnerId, subject)
                .orElseGet(MarkEntity::new);
        e.setOwnerEmail(owner);
        e.setLearnerId(learnerId);
        e.setName(name);
        e.setClassName(year);
        e.setSubject(subject);
        e.setScore(mark.score());
        repo.save(e);

        // Keep learner name synchronized across all marks for this learner in the same year
        List<MarkEntity> existing = repo.findByOwnerEmailAndClassNameAndLearnerId(owner, year, learnerId);
        for (MarkEntity row : existing) {
            if (!name.equals(row.getName())) {
                row.setName(name);
                repo.save(row);
            }
        }
    }

    @Transactional
    public String saveLearnerMarks(String owner, String learnerId, String name, String year,
                                   Map<String, Double> scores) {
        String cleanYear = year.trim();
        String cleanName = name.trim();
        String assignedId = (learnerId == null || learnerId.isBlank())
                ? nextLearnerId(owner, cleanYear)
                : learnerId.trim();

        upsertStudent(owner, cleanYear, assignedId, cleanName);

        for (String subject : COMPULSORY_SUBJECTS) {
            Double score = scores.get(subject);
            if (score != null) {
                addMark(owner, new Mark(assignedId, cleanName, cleanYear, subject, score));
            }
        }
        return assignedId;
    }

    @Transactional
    public void deleteLearner(String owner, String year, String learnerId) {
        String cleanYear = year.trim();
        String cleanId = learnerId.trim();
        repo.deleteByOwnerEmailAndClassNameAndLearnerId(owner, cleanYear, cleanId);
        students.deleteByOwnerEmailAndClassNameAndLearnerId(owner, cleanYear, cleanId);
    }

    public static String gradeFor(double average) {
        if (average >= 80) return "A";
        if (average >= 70) return "B";
        if (average >= 60) return "C";
        if (average >= 50) return "D";
        if (average >= 40) return "E";
        return "F";
    }

    public List<YearSummary> yearSummaries(String owner) {
        Map<String, Set<String>> learnersByYear = new HashMap<>();
        for (StudentEntity s : students.findByOwnerEmail(owner)) {
            if (YEARS.contains(s.getClassName())) {
                learnersByYear
                        .computeIfAbsent(s.getClassName(), k -> new HashSet<>())
                        .add(s.getLearnerId());
            }
        }
        for (MarkEntity m : repo.findByOwnerEmail(owner)) {
            if (YEARS.contains(m.getClassName())) {
                learnersByYear
                        .computeIfAbsent(m.getClassName(), k -> new HashSet<>())
                        .add(m.getLearnerId());
            }
        }
        return YEARS.stream()
                .map(y -> new YearSummary(y, learnersByYear.getOrDefault(y, Set.of()).size()))
                .toList();
    }

    public List<LearnerResult> computeResults(String owner) {
        return computeResults(owner, null);
    }

    public List<LearnerResult> computeResults(String owner, String year) {
        List<MarkEntity> entities = (year != null && !year.isBlank())
                ? repo.findByOwnerEmailAndClassName(owner, year.trim())
                : repo.findByOwnerEmail(owner);

        // Build lookup of canonical student names stored in the students table
        List<StudentEntity> studentRows = (year != null && !year.isBlank())
                ? students.findByOwnerEmailAndClassName(owner, year.trim())
                : students.findByOwnerEmail(owner);
        Map<String, String> nameByKey = new HashMap<>();
        for (StudentEntity s : studentRows) {
            nameByKey.put(s.getClassName() + "::" + s.getLearnerId(), s.getName());
        }

        List<Mark> marks = entities.stream()
                .map(e -> new Mark(e.getLearnerId(), e.getName(), e.getClassName(),
                        e.getSubject(), e.getScore()))
                .toList();

        // Group by (className + learnerId) so different years stay strictly separate
        Map<String, List<Mark>> byLearner = marks.stream()
                .collect(Collectors.groupingBy(m -> m.className() + "::" + m.learnerId()));

        List<LearnerResult> list = new ArrayList<>();
        for (Map.Entry<String, List<Mark>> entry : byLearner.entrySet()) {
            List<Mark> learnerMarks = entry.getValue();
            Mark first = learnerMarks.get(0);
            String studentName = nameByKey.getOrDefault(entry.getKey(), first.name());

            Map<String, Double> raw = new HashMap<>();
            for (Mark m : learnerMarks) {
                raw.put(m.subject(), m.score());
            }

            // Order compulsory subjects consistently
            Map<String, Double> subjects = new LinkedHashMap<>();
            for (String subj : COMPULSORY_SUBJECTS) {
                if (raw.containsKey(subj)) {
                    subjects.put(subj, raw.remove(subj));
                }
            }
            raw.forEach(subjects::put);

            double total = 0;
            for (double s : subjects.values()) {
                total += s;
            }
            double average = Math.round(total / subjects.size() * 10.0) / 10.0;
            list.add(new LearnerResult(first.learnerId(), studentName, first.className(),
                    subjects, total, average, gradeFor(average), 0));
        }

        list.sort(Comparator.comparingDouble(LearnerResult::total).reversed()
                .thenComparing(LearnerResult::name, String.CASE_INSENSITIVE_ORDER));

        // Assign positions (learners with equal totals share a position)
        List<LearnerResult> ranked = new ArrayList<>();
        int position = 0;
        double previousTotal = -1;
        for (int i = 0; i < list.size(); i++) {
            LearnerResult r = list.get(i);
            if (r.total() != previousTotal) {
                position = i + 1;
                previousTotal = r.total();
            }
            ranked.add(new LearnerResult(r.learnerId(), r.name(), r.className(),
                    r.subjects(), r.total(), r.average(), r.grade(), position));
        }
        return ranked;
    }

    public Optional<LearnerResult> findResult(String owner, String year, String learnerId) {
        return computeResults(owner, year).stream()
                .filter(r -> r.learnerId().equals(learnerId))
                .findFirst();
    }

    @Transactional
    public void seed(String owner, String year) {
        String targetYear = isValidYear(year) ? year.trim() : "Year 1";

        Object[][] data = {
                {"Aisha Nakato", 85, 78, 82, 90},
                {"Brian Okello", 62, 70, 68, 55},
                {"Cynthia Namu", 45, 52, 48, 38},
                {"David Mugisha", 91, 88, 86, 94},
                {"Esther Auma", 70, 66, 74, 72}
        };
        for (Object[] row : data) {
            Map<String, Double> scores = new LinkedHashMap<>();
            for (int i = 0; i < COMPULSORY_SUBJECTS.size(); i++) {
                scores.put(COMPULSORY_SUBJECTS.get(i), ((Integer) row[i + 1]).doubleValue());
            }
            saveLearnerMarks(owner, null, (String) row[0], targetYear, scores);
        }
    }
}
