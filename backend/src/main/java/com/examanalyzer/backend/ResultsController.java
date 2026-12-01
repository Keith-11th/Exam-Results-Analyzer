package com.examanalyzer.backend;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api")
public class ResultsController {

    public record LearnerSubmission(
            String learnerId,
            String name,
            String className,
            Map<String, Double> scores) {}

    private final ResultsService service;
    private final JsonMapper jsonMapper;
    private final String pythonCommand;
    private final String scriptPath;

    public ResultsController(
            ResultsService service,
            JsonMapper jsonMapper,
            @Value("${app.python.command:python}") String pythonCommand,
            @Value("${app.python.script:../analytics/analyze.py}") String scriptPath) {
        this.service = service;
        this.jsonMapper = jsonMapper;
        this.pythonCommand = pythonCommand;
        this.scriptPath = scriptPath;
    }

    @GetMapping("/years")
    public List<ResultsService.YearSummary> years(Authentication auth) {
        return service.yearSummaries(auth.getName());
    }

    @PostMapping("/learners")
    public ResponseEntity<Object> saveLearner(@RequestBody LearnerSubmission submission, Authentication auth) {
        if (submission == null
                || submission.name() == null || submission.name().isBlank()
                || !ResultsService.isValidYear(submission.className())
                || submission.scores() == null) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Student full name, a valid year (Year 1 to Year 7), and all 4 subject scores are required."));
        }

        Map<String, Double> normalizedScores = new LinkedHashMap<>();
        for (Map.Entry<String, Double> entry : submission.scores().entrySet()) {
            Optional<String> canonical = ResultsService.canonicalSubject(entry.getKey());
            if (canonical.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error",
                        "Only the 4 compulsory subjects are allowed: Mathematics, English, Social Studies, and Science."));
            }
            Double val = entry.getValue();
            if (val == null || val.isNaN() || val < 0 || val > 100) {
                return ResponseEntity.badRequest().body(Map.of("error",
                        "Each subject score must be a number between 0 and 100."));
            }
            normalizedScores.put(canonical.get(), val);
        }

        for (String required : ResultsService.COMPULSORY_SUBJECTS) {
            if (!normalizedScores.containsKey(required)) {
                return ResponseEntity.badRequest().body(Map.of("error",
                        "All 4 compulsory subjects are required: Mathematics, English, Social Studies, and Science."));
            }
        }

        String year = submission.className().trim();
        String assignedId = service.saveLearnerMarks(
                auth.getName(), submission.learnerId(), submission.name(), year, normalizedScores);

        return service.findResult(auth.getName(), year, assignedId)
                .<ResponseEntity<Object>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.ok(submission));
    }

    @DeleteMapping("/learners/{id}")
    public ResponseEntity<Object> deleteLearner(
            @PathVariable("id") String id,
            @RequestParam("year") String year,
            Authentication auth) {
        if (!ResultsService.isValidYear(year)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Select a valid year (Year 1 to Year 7)."));
        }
        service.deleteLearner(auth.getName(), year, id);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/marks")
    public ResponseEntity<Object> addMark(@RequestBody Mark mark, Authentication auth) {
        Optional<String> canonical = mark == null ? Optional.empty() : ResultsService.canonicalSubject(mark.subject());
        boolean invalid = mark == null
                || mark.learnerId() == null || mark.learnerId().isBlank()
                || mark.name() == null || mark.name().isBlank()
                || !ResultsService.isValidYear(mark.className())
                || canonical.isEmpty()
                || Double.isNaN(mark.score()) || mark.score() < 0 || mark.score() > 100;
        if (invalid) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Provide Learner ID, name, Year 1–Year 7, a compulsory subject (Mathematics, English, Social Studies, Science), and a score between 0 and 100."));
        }
        Mark normalized = new Mark(
                mark.learnerId().trim(),
                mark.name().trim(),
                mark.className().trim(),
                canonical.get(),
                mark.score());
        service.addMark(auth.getName(), normalized);
        return ResponseEntity.ok(normalized);
    }

    @PostMapping("/sample-data")
    public ResponseEntity<Object> sampleData(
            @RequestParam(value = "year", required = false) String year,
            Authentication auth) {
        String targetYear = (year == null || year.isBlank()) ? "Year 1" : year.trim();
        if (!ResultsService.isValidYear(targetYear)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Select a valid year (Year 1 to Year 7)."));
        }
        service.seed(auth.getName(), targetYear);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/results")
    public ResponseEntity<Object> results(
            @RequestParam(value = "year", required = false) String year,
            Authentication auth) {
        if (year != null && !year.isBlank() && !ResultsService.isValidYear(year)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Select a valid year (Year 1 to Year 7)."));
        }
        return ResponseEntity.ok(service.computeResults(auth.getName(), year));
    }

    @GetMapping("/results/{id}")
    public ResponseEntity<LearnerResult> result(
            @PathVariable("id") String id,
            @RequestParam(value = "year", required = false) String year,
            Authentication auth) {
        return service.findResult(auth.getName(), year, id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/analysis")
    public ResponseEntity<String> analysis(
            @RequestParam(value = "year", required = false) String year,
            Authentication auth) {
        if (year != null && !year.isBlank() && !ResultsService.isValidYear(year)) {
            return ResponseEntity.badRequest()
                    .contentType(MediaType.TEXT_PLAIN)
                    .body("Select a valid year (Year 1 to Year 7).");
        }
        try {
            String json = jsonMapper.writeValueAsString(service.computeResults(auth.getName(), year));

            Process process = new ProcessBuilder(pythonCommand, scriptPath, "--stdin")
                    .redirectErrorStream(true)
                    .start();
            try (OutputStream os = process.getOutputStream()) {
                os.write(json.getBytes(StandardCharsets.UTF_8));
            }
            String output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);

            if (!process.waitFor(20, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                return ResponseEntity.status(500)
                        .contentType(MediaType.TEXT_PLAIN)
                        .body("Python analysis timed out.");
            }
            if (process.exitValue() != 0) {
                return ResponseEntity.status(500)
                        .contentType(MediaType.TEXT_PLAIN)
                        .body("Python analysis failed: " + output);
            }
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(output);
        } catch (Exception e) {
            return ResponseEntity.status(500)
                    .contentType(MediaType.TEXT_PLAIN)
                    .body("Could not run Python: " + e.getMessage());
        }
    }
}
