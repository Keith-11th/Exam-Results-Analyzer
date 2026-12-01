package com.examanalyzer.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.net.CookieManager;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.datasource.url=jdbc:h2:mem:testdb;DB_CLOSE_DELAY=-1",
                "spring.jpa.hibernate.ddl-auto=create-drop"
        }
)
class BackendApplicationTests {

    @LocalServerPort
    private int port;

    @Autowired
    private StudentRepository studentRepository;

    private HttpClient newClient() {
        return HttpClient.newBuilder()
                .cookieHandler(new CookieManager())
                .build();
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    private String enc(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private HttpResponse<String> get(HttpClient client, String path) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url(path)))
                .GET()
                .build();
        return client.send(req, HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> post(HttpClient client, String path, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url(path)));
        if (json != null) {
            b.header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json));
        } else {
            b.POST(HttpRequest.BodyPublishers.noBody());
        }
        return client.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> delete(HttpClient client, String path) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url(path)))
                .DELETE()
                .build();
        return client.send(req, HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void contextLoads() {
    }

    @Test
    void fullAuthAutoIdYearIsolationAndDatabasePersistenceFlow() throws Exception {
        HttpClient teacherA = newClient();
        HttpClient teacherB = newClient();

        // 1. Unauthenticated requests are rejected with 401
        assertEquals(401, get(teacherA, "/api/auth/me").statusCode());
        assertEquals(401, get(teacherA, "/api/results?year=" + enc("Year 1")).statusCode());
        assertEquals(401, get(teacherA, "/api/analysis?year=" + enc("Year 1")).statusCode());

        // 2. Register Teacher A
        var regA = post(teacherA, "/api/auth/register",
                "{\"name\":\"Alice Teacher\",\"email\":\"alice@school.edu\",\"password\":\"password123\"}");
        assertEquals(200, regA.statusCode());

        // 3. Reject invalid year ("Grade 7") and non-compulsory subjects ("History")
        var badYear = post(teacherA, "/api/learners",
                "{\"name\":\"Grace\",\"className\":\"Grade 7\","
                        + "\"scores\":{\"Mathematics\":80,\"English\":75,\"Social Studies\":70,\"Science\":85}}");
        assertEquals(400, badYear.statusCode());

        var badSubject = post(teacherA, "/api/learners",
                "{\"name\":\"Grace\",\"className\":\"Year 1\","
                        + "\"scores\":{\"Mathematics\":80,\"English\":75,\"History\":70,\"Science\":85}}");
        assertEquals(400, badSubject.statusCode());

        // 4. Add students WITHOUT supplying learnerId -> auto-assigned Y1-001, Y1-002, and Y4-001
        var saveY1First = post(teacherA, "/api/learners",
                "{\"name\":\"Grace Atim\",\"className\":\"Year 1\","
                        + "\"scores\":{\"Mathematics\":80,\"English\":74,\"Social Studies\":82,\"Science\":88}}");
        assertEquals(200, saveY1First.statusCode());
        assertTrue(saveY1First.body().contains("\"learnerId\":\"Y1-001\""));
        assertTrue(saveY1First.body().contains("Grace Atim"));

        var saveY1Second = post(teacherA, "/api/learners",
                "{\"name\":\"Peter Kato\",\"className\":\"Year 1\","
                        + "\"scores\":{\"Mathematics\":64,\"English\":71,\"Social Studies\":68,\"Science\":73}}");
        assertEquals(200, saveY1Second.statusCode());
        assertTrue(saveY1Second.body().contains("\"learnerId\":\"Y1-002\""));

        var saveY4First = post(teacherA, "/api/learners",
                "{\"name\":\"Samuel Kigozi\",\"className\":\"Year 4\","
                        + "\"scores\":{\"Mathematics\":65,\"English\":70,\"Social Studies\":60,\"Science\":68}}");
        assertEquals(200, saveY4First.statusCode());
        assertTrue(saveY4First.body().contains("\"learnerId\":\"Y4-001\""));

        // Verify student names are explicitly saved in the students database table
        var y1StudentsInDb = studentRepository.findByOwnerEmailAndClassName("alice@school.edu", "Year 1");
        assertEquals(2, y1StudentsInDb.size());
        assertTrue(y1StudentsInDb.stream().anyMatch(s -> s.getLearnerId().equals("Y1-001") && s.getName().equals("Grace Atim")));
        assertTrue(y1StudentsInDb.stream().anyMatch(s -> s.getLearnerId().equals("Y1-002") && s.getName().equals("Peter Kato")));

        // 5. Update an existing student by ID (name + score updated in DB under same ID)
        var editY1First = post(teacherA, "/api/learners",
                "{\"learnerId\":\"Y1-001\",\"name\":\"Grace Atim Updated\",\"className\":\"Year 1\","
                        + "\"scores\":{\"Mathematics\":92,\"English\":85,\"Social Studies\":86,\"Science\":90}}");
        assertEquals(200, editY1First.statusCode());
        assertTrue(editY1First.body().contains("Grace Atim Updated"));
        assertEquals(2, studentRepository.findByOwnerEmailAndClassName("alice@school.edu", "Year 1").size());

        // 6. Verify Year 1 and Year 4 rosters are completely separate
        var y1Results = get(teacherA, "/api/results?year=" + enc("Year 1"));
        assertTrue(y1Results.body().contains("Grace Atim Updated"));
        assertFalse(y1Results.body().contains("Samuel Kigozi"));

        var y4Results = get(teacherA, "/api/results?year=" + enc("Year 4"));
        assertTrue(y4Results.body().contains("Samuel Kigozi"));
        assertFalse(y4Results.body().contains("Grace Atim"));

        // 7. Seed sample data strictly into Year 7 and verify upgraded Python analysis for Year 7
        assertEquals(200, post(teacherA, "/api/sample-data?year=" + enc("Year 7"), null).statusCode());
        var y7Analysis = get(teacherA, "/api/analysis?year=" + enc("Year 7"));
        assertEquals(200, y7Analysis.statusCode());
        assertTrue(y7Analysis.body().contains("Social Studies"));
        assertTrue(y7Analysis.body().contains("Aisha Nakato"));
        assertTrue(y7Analysis.body().contains("\"passRate\": 80.0"));
        assertTrue(y7Analysis.body().contains("\"medianAverage\":"));
        assertTrue(y7Analysis.body().contains("\"topPerformers\":"));
        assertTrue(y7Analysis.body().contains("\"below50\":"));

        // 8. Delete student from Year 4 -> removed from both students & marks tables
        assertEquals(200, delete(teacherA, "/api/learners/Y4-001?year=" + enc("Year 4")).statusCode());
        assertEquals("[]", get(teacherA, "/api/results?year=" + enc("Year 4")).body());
        assertTrue(studentRepository.findByOwnerEmailAndClassName("alice@school.edu", "Year 4").isEmpty());

        // 9. Teacher B sees empty rosters across all years
        var regB = post(teacherB, "/api/auth/register",
                "{\"name\":\"Bob Teacher\",\"email\":\"bob@school.edu\",\"password\":\"password123\"}");
        assertEquals(200, regB.statusCode());
        assertEquals("[]", get(teacherB, "/api/results?year=" + enc("Year 1")).body());
        assertEquals("[]", get(teacherB, "/api/results?year=" + enc("Year 7")).body());

        // Non-admin cannot access admin endpoints
        assertEquals(403, get(teacherB, "/api/admin/teachers").statusCode());
    }

    @Test
    void defaultOtpAndAdminTeacherProvisioningFlow() throws Exception {
        HttpClient admin = newClient();
        HttpClient teacher = newClient();

        // 1. Seeded School Admin signs in with default OTP -> mustChangePassword is true
        var adminLogin = post(admin, "/api/auth/login",
                "{\"email\":\"admin@school.edu\",\"password\":\"School@2026\"}");
        assertEquals(200, adminLogin.statusCode());
        assertTrue(adminLogin.body().contains("\"role\":\"ADMIN\""));
        assertTrue(adminLogin.body().contains("\"mustChangePassword\":true"));

        // 2. Protected endpoints are blocked with 403 until default OTP is changed
        assertEquals(403, get(admin, "/api/results?year=" + enc("Year 1")).statusCode());
        assertEquals(403, get(admin, "/api/admin/teachers").statusCode());

        // 3. Changing to same OTP fails (400); changing to a personal password succeeds (200)
        var samePass = post(admin, "/api/auth/change-password",
                "{\"currentPassword\":\"School@2026\",\"newPassword\":\"School@2026\"}");
        assertEquals(400, samePass.statusCode());

        var adminChange = post(admin, "/api/auth/change-password",
                "{\"currentPassword\":\"School@2026\",\"newPassword\":\"AdminSecure#99\"}");
        assertEquals(200, adminChange.statusCode());
        assertTrue(adminChange.body().contains("\"mustChangePassword\":false"));

        // 4. Admin can now create a teacher with default OTP
        var created = post(admin, "/api/admin/teachers",
                "{\"name\":\"Sarah Namazzi\",\"email\":\"sarah@school.edu\",\"temporaryOtp\":\"\"}");
        assertEquals(200, created.statusCode());
        assertTrue(created.body().contains("\"temporaryOtp\":\"School@2026\""));
        assertTrue(created.body().contains("\"mustChangePassword\":true"));

        // 5. Sarah signs in with default OTP -> blocked until she sets her own password
        var sarahLogin = post(teacher, "/api/auth/login",
                "{\"email\":\"sarah@school.edu\",\"password\":\"School@2026\"}");
        assertEquals(200, sarahLogin.statusCode());
        assertTrue(sarahLogin.body().contains("\"mustChangePassword\":true"));
        assertEquals(403, get(teacher, "/api/results?year=" + enc("Year 1")).statusCode());

        var sarahChange = post(teacher, "/api/auth/change-password",
                "{\"currentPassword\":\"School@2026\",\"newPassword\":\"SarahPrivate#2026\"}");
        assertEquals(200, sarahChange.statusCode());
        assertTrue(sarahChange.body().contains("\"mustChangePassword\":false"));
        assertEquals(200, get(teacher, "/api/results?year=" + enc("Year 1")).statusCode());

        // 6. Admin resets Sarah's OTP -> Sarah must change password again
        var reset = post(admin, "/api/admin/teachers/reset-otp",
                "{\"email\":\"sarah@school.edu\",\"temporaryOtp\":\"TempOtp#77\"}");
        assertEquals(200, reset.statusCode());
        assertTrue(reset.body().contains("\"temporaryOtp\":\"TempOtp#77\""));
        assertEquals(403, get(teacher, "/api/results?year=" + enc("Year 1")).statusCode());
    }
}
