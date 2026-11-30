package com.examanalyzer.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import org.junit.jupiter.api.Test;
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

    private HttpClient newClient() {
        return HttpClient.newBuilder()
                .cookieHandler(new CookieManager())
                .build();
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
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

    @Test
    void contextLoads() {
    }

    @Test
    void fullAuthIsolationAndAnalysisFlow() throws Exception {
        HttpClient teacherA = newClient();
        HttpClient teacherB = newClient();

        // 1. Unauthenticated requests are rejected with 401
        assertEquals(401, get(teacherA, "/api/auth/me").statusCode());
        assertEquals(401, get(teacherA, "/api/results").statusCode());
        assertEquals(401, get(teacherA, "/api/analysis").statusCode());

        // 2. Invalid registration rejected with 400
        var badReg = post(teacherA, "/api/auth/register",
                "{\"name\":\"Alice\",\"email\":\"alice@school.edu\",\"password\":\"short\"}");
        assertEquals(400, badReg.statusCode());

        // 3. Register Teacher A -> signed in via session cookie
        var regA = post(teacherA, "/api/auth/register",
                "{\"name\":\"Alice Teacher\",\"email\":\"alice@school.edu\",\"password\":\"password123\"}");
        assertEquals(200, regA.statusCode());
        assertTrue(regA.body().contains("alice@school.edu"));

        // Duplicate email returns 409
        var dupReg = post(teacherB, "/api/auth/register",
                "{\"name\":\"Other\",\"email\":\"alice@school.edu\",\"password\":\"password123\"}");
        assertEquals(409, dupReg.statusCode());

        // 4. /api/auth/me works with session cookie
        var meA = get(teacherA, "/api/auth/me");
        assertEquals(200, meA.statusCode());
        assertTrue(meA.body().contains("Alice Teacher"));

        // 5. Teacher A starts empty, then loads sample data and adds a mark
        assertEquals("[]", get(teacherA, "/api/results").body());
        assertEquals(200, post(teacherA, "/api/sample-data", null).statusCode());

        var badMark = post(teacherA, "/api/marks",
                "{\"learnerId\":\"L006\",\"name\":\"Grace\",\"className\":\"Grade 7\",\"subject\":\"Math\",\"score\":150}");
        assertEquals(400, badMark.statusCode());

        var addMark = post(teacherA, "/api/marks",
                "{\"learnerId\":\"L006\",\"name\":\"Grace Atim\",\"className\":\"Grade 7\",\"subject\":\"Math\",\"score\":74}");
        assertEquals(200, addMark.statusCode());

        var resultsA = get(teacherA, "/api/results");
        assertEquals(200, resultsA.statusCode());
        assertTrue(resultsA.body().contains("Grace Atim"));
        assertTrue(resultsA.body().contains("Aisha Nakato"));

        // 6. Python analysis endpoint works with authenticated session via --stdin
        var analysisA = get(teacherA, "/api/analysis");
        assertEquals(200, analysisA.statusCode());
        assertTrue(analysisA.body().contains("classAverage"));
        assertTrue(analysisA.body().contains("Grace Atim"));

        // 7. Teacher B registers and cannot see Teacher A's marks
        var regB = post(teacherB, "/api/auth/register",
                "{\"name\":\"Bob Teacher\",\"email\":\"bob@school.edu\",\"password\":\"password123\"}");
        assertEquals(200, regB.statusCode());
        assertEquals("[]", get(teacherB, "/api/results").body());

        // 8. Logout invalidates Teacher A's session
        assertEquals(200, post(teacherA, "/api/auth/logout", null).statusCode());
        assertEquals(401, get(teacherA, "/api/auth/me").statusCode());

        // 9. Wrong password returns 401; correct password signs back in with saved marks intact
        var badLogin = post(teacherA, "/api/auth/login",
                "{\"email\":\"alice@school.edu\",\"password\":\"wrongpass\"}");
        assertEquals(401, badLogin.statusCode());

        var loginA = post(teacherA, "/api/auth/login",
                "{\"email\":\"alice@school.edu\",\"password\":\"password123\"}");
        assertEquals(200, loginA.statusCode());
        assertTrue(get(teacherA, "/api/results").body().contains("Grace Atim"));
    }
}
