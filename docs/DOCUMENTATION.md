# Exam Results Analyzer — Technical Documentation

This document describes the architecture, data model, authentication design, API contracts, frontend structure, Python analytics logic, testing strategy, and deployment notes for **Exam Results Analyzer**.

---

## 1. System Architecture

The application is split into three cooperating layers:

```mermaid
flowchart LR
    Browser["React App (Vite :5173)"] -- "HTTP + JSESSIONID cookie\n(/api/* via Vite proxy)" --> API["Spring Boot API (:8080)"]
    API -- "Spring Data JPA" --> DB[("H2 File DB\nbackend/data/examdb.mv.db")]
    API -- "JSON via stdin\n(python ../analytics/analyze.py --stdin)" --> PY["Python Analytics Script"]
    PY -- "JSON via stdout" --> API
```

### Request Flow
1. **Frontend (`frontend/`)** runs on Vite (`http://localhost:5173`). All API calls target relative `/api/...` paths.
2. **Vite Dev Proxy (`frontend/vite.config.js`)** forwards `/api/*` to `http://localhost:8080`. Because the browser communicates with a single origin, `JSESSIONID` cookies with `SameSite=Lax` work automatically without cross-origin credential issues.
3. **Spring Security (`SecurityConfig.java`)** intercepts every `/api/**` request:
   - Permits `POST /api/auth/register`, `POST /api/auth/login`, and `POST /api/auth/logout`.
   - Requires an authenticated session for all other `/api/**` endpoints, returning `401 Unauthorized` instead of an HTML login redirect.
4. **Controllers & Services (`ResultsController.java`, `ResultsService.java`)** read `auth.getName()` (the signed-in teacher's normalized email) and scope all reads and writes exclusively to that teacher.
5. **Python Analytics (`analytics/analyze.py`)** is invoked as a subprocess by `GET /api/analysis` with the `--stdin` flag. Java writes the authenticated teacher's computed results JSON to the process's stdin and reads the JSON analysis from stdout (with a 20-second timeout).

---

## 2. Database Schema

The backend uses Spring Data JPA with Hibernate (`spring.jpa.hibernate.ddl-auto=update`) backed by an H2 embedded file database at `jdbc:h2:file:./data/examdb` (ignored by Git via `.gitignore`).

### `users` Table (`UserEntity`)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `BIGINT` | Primary key, auto-increment | Internal user ID |
| `email` | `VARCHAR` | `UNIQUE`, `NOT NULL` | Teacher's email (lowercased & trimmed), used as principal & mark owner key |
| `name` | `VARCHAR` | | Teacher's display name |
| `password_hash` | `VARCHAR` | | BCrypt password hash |

### `marks` Table (`MarkEntity`)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `BIGINT` | Primary key, auto-increment | Internal mark row ID |
| `owner_email` | `VARCHAR` | | Email of the teacher who owns this mark |
| `learner_id` | `VARCHAR` | | School/class identifier for the learner (e.g. `L001`) |
| `name` | `VARCHAR` | | Learner's full name |
| `class_name` | `VARCHAR` | | Class/grade label (e.g. `Grade 7`) |
| `subject` | `VARCHAR` | | Subject name (matched case-insensitively on update) |
| `score` | `DOUBLE` | `0.0` to `100.0` (validated by controller) | Learner's exam score |

### Upsert Behaviour
When `ResultsService.addMark(owner, mark)` runs, it looks up an existing record by `(ownerEmail, learnerId, subjectIgnoreCase)`. If found, that record is updated in place; otherwise, a new row is inserted.

---

## 3. Authentication & Security Model

- **Password hashing:** `BCryptPasswordEncoder` (configured as a Spring bean in `SecurityConfig.java`). Raw passwords are never persisted or logged.
- **Session management:** `AuthController.signIn(...)` creates an authenticated `UsernamePasswordAuthenticationToken` with `ROLE_TEACHER`, stores it in a new `SecurityContext`, and persists it to the HTTP session via `HttpSessionSecurityContextRepository`.
- **Session cookie configuration (`application.properties`):**
  - `server.servlet.session.cookie.same-site=lax`
  - `server.servlet.session.timeout=8h`
- **Multi-teacher isolation:** Every repository query (`findByOwnerEmail`, `findByOwnerEmailAndLearnerIdAndSubjectIgnoreCase`) filters by the authenticated teacher's email from `Authentication.getName()`. Teachers cannot read or overwrite another teacher's learners.
- **Logout:** `POST /api/auth/logout` invalidates the active `HttpSession` and clears `SecurityContextHolder`.

---

## 4. REST API Contract

### `POST /api/auth/register`
Creates a new teacher account and starts an authenticated session.

- **Request body:**
  ```json
  { "name": "Keith Kirabo", "email": "keith@school.edu", "password": "password123" }
  ```
- **Validation:** `name` non-empty, `email` contains `@`, `password` length ≥ 8.
- **Responses:**
  - `200 OK`: `{ "name": "Keith Kirabo", "email": "keith@school.edu" }` + `Set-Cookie: JSESSIONID=...`
  - `400 Bad Request`: `{ "error": "Enter your name, a valid email and a password of at least 8 characters." }`
  - `409 Conflict`: `{ "error": "An account with that email already exists." }`

### `POST /api/auth/login`
Authenticates an existing teacher and starts a session.

- **Request body:**
  ```json
  { "email": "keith@school.edu", "password": "password123" }
  ```
- **Responses:**
  - `200 OK`: `{ "name": "Keith Kirabo", "email": "keith@school.edu" }` + `Set-Cookie: JSESSIONID=...`
  - `401 Unauthorized`: `{ "error": "Wrong email or password." }`

### `GET /api/auth/me`
Checks the active session and returns the current teacher's profile.

- **Responses:**
  - `200 OK`: `{ "name": "Keith Kirabo", "email": "keith@school.edu" }`
  - `401 Unauthorized`: Not signed in or session expired.

### `POST /api/auth/logout`
Invalidates the active HTTP session.

- **Response:** `200 OK` (empty body).

### `POST /api/marks`
Adds a new mark or updates an existing mark for the same `(learnerId, subject)`.

- **Request body:**
  ```json
  {
    "learnerId": "L006",
    "name": "Grace Atim",
    "className": "Grade 7",
    "subject": "Math",
    "score": 74
  }
  ```
- **Validation:** All string fields must be non-blank; `score` must satisfy `0 <= score <= 100`.
- **Responses:**
  - `200 OK`: Echoes the saved mark JSON.
  - `400 Bad Request`: `{ "error": "All fields are required and the score must be between 0 and 100." }`
  - `401 Unauthorized`: Session missing or expired.

### `POST /api/sample-data`
Seeds 5 sample learners (`L001`–`L005`, `Grade 7`, across `Math`, `English`, and `Science`) into the signed-in teacher's account.

- **Response:** `200 OK` (empty body).

### `GET /api/results`
Returns all ranked learners owned by the signed-in teacher, ordered by descending `total`. Learners with equal totals receive the same `position` (standard competition ranking: `1, 1, 3`).

- **Response (`200 OK`):**
  ```json
  [
    {
      "learnerId": "L004",
      "name": "David Mugisha",
      "className": "Grade 7",
      "subjects": { "Math": 91.0, "English": 88.0, "Science": 94.0 },
      "total": 273.0,
      "average": 91.0,
      "grade": "A",
      "position": 1
    }
  ]
  ```

### `GET /api/results/{id}`
Returns the computed `LearnerResult` for a single learner belonging to the signed-in teacher.

- **Responses:** `200 OK` with `LearnerResult`, or `404 Not Found`.

### `GET /api/analysis`
Runs `analytics/analyze.py --stdin` against the signed-in teacher's current results and returns class insights and learner comments.

- **Response (`200 OK`):**
  ```json
  {
    "summary": {
      "learners": 5,
      "classAverage": 70.4,
      "hardestSubject": "English",
      "easiestSubject": "Science",
      "gradeCounts": { "A": 2, "B": 1, "C": 1, "E": 1 },
      "needsAttention": ["Cynthia Namu"]
    },
    "subjects": {
      "Math": { "average": 70.6, "highest": 91.0, "lowest": 45.0 }
    },
    "learners": [
      {
        "learnerId": "L001",
        "name": "Aisha Nakato",
        "strongest": "Science",
        "weakest": "English",
        "comment": "Aisha is performing excellently, with an average of 84.3% (grade A) and position 2 of 5. ..."
      }
    ]
  }
  ```
- When a teacher has no marks yet, returns `{"summary": {"learners": 0}, "subjects": {}, "learners": []}`.
- **Error response (`500 Internal Server Error`, `text/plain`):** Returned if Python cannot be launched, times out (>20s), or exits with a non-zero status.

---

## 5. Frontend Architecture (`frontend/src/App.jsx`)

- **Session Lifecycle:** On mount, `App` calls `GET /api/auth/me`:
  - `user === undefined`: renders a brief *"Checking your session..."* state to avoid flashing the login card.
  - `user === null`: renders the centered **Sign in / Create account** card.
  - `user` object present: renders the full teacher dashboard (header with teacher name/email + **Log out**, mark entry form, class insights, class ranking table, and individual report).
- **Session Expiry Handling:** Any `401` response during `loadResults`, `handleSubmit`, or `handleLoadSampleData` triggers `expireSession()`, returning the user cleanly to the login screen with a clear message.
- **Empty State Onboarding:** When a new teacher signs in with 0 marks, the **Class ranking** card displays a **Load sample data** button alongside an instructional prompt.
- **Print Styles (`App.css`):** `@media print` hides forms, navigation/user controls, buttons, errors, and non-report cards so clicking **Print report** prints only the selected learner's report cleanly.

---

## 6. Python Analytics Engine (`analytics/analyze.py`)

Uses only Python's standard library (`json`, `sys`, `urllib.request`).

- **Input modes:**
  - `--stdin`: Reads a JSON array of `LearnerResult` objects from `sys.stdin` (used by `ResultsController.analysis` so authenticated teacher data is passed safely without making an unauthenticated HTTP callback).
  - Default (no flag): Fetches from `http://localhost:8080/api/results` (retained for standalone CLI debugging).
- **Computed metrics:**
  - Per-subject `average`, `highest`, and `lowest`
  - Overall `classAverage` (mean of learner averages, rounded to 1 decimal place)
  - `hardestSubject` (lowest subject average) and `easiestSubject` (highest subject average)
  - `gradeCounts` distribution and `needsAttention` list (`average < 50`)
- **Comment rules (`build_comment`):**
  1. Opening performance phrase mapped from grade `A`–`F`, average %, and class rank.
  2. Strongest vs. weakest subject (when a learner has ≥ 2 subjects); uses a softer phrasing (*"Relatively weaker in X, though still strong"*) when the weakest score is still ≥ 70.
  3. Comparison against the class average (points above, below, or equal).
  4. Actionable recommendation: parent/guardian follow-up if `avg < 50`, targeted revision if weakest subject `< 50`, or encouragement otherwise.

---

## 7. Testing & Verification

### Automated Backend Integration Tests
[BackendApplicationTests.java](../backend/src/test/java/com/examanalyzer/backend/BackendApplicationTests.java) starts the real Spring Boot server on a random port with an isolated in-memory H2 database (`jdbc:h2:mem:testdb`, `create-drop`) so tests never modify local development data.

It verifies:
1. Unauthenticated requests to `/api/auth/me`, `/api/results`, and `/api/analysis` return `401`.
2. Invalid registration payloads return `400`; duplicate emails return `409`.
3. Teacher registration issues a `JSESSIONID` cookie and `/api/auth/me` returns the teacher profile.
4. New teachers start with an empty result list (`[]`), can load sample data, cannot save out-of-range scores (`400`), and can save valid marks (`200`).
5. `GET /api/analysis` executes `analytics/analyze.py --stdin` and returns valid class insights and comments.
6. A second registered teacher sees `[]` (verifying full data isolation).
7. `POST /api/auth/logout` invalidates the session (`401` afterward).
8. Login rejects wrong passwords (`401`) and restores access to previously saved marks on valid credentials (`200`).

### Commands
```bash
# Backend integration tests
cd backend
mvnw test

# Frontend lint and production bundle check
cd frontend
npm run lint
npm run build
```

---

## 8. Troubleshooting & Production Notes

- **`Could not run Python` error:** Ensure Python 3 is installed and available on `PATH` as `python`. If your system uses `py` or `python3`, update `PYTHON` in `ResultsController.java`.
- **Resetting local data:** Stop the backend and delete `backend/data/examdb.mv.db`; Spring Boot/Hibernate will recreate empty tables on the next startup.
- **Preparing for production deployment:**
  - Serve the built `frontend/dist` bundle behind the same domain/reverse proxy as the backend (e.g., Nginx or serving static files from Spring Boot), or configure explicit CORS with `allowCredentials(true)` in `SecurityConfig.java`.
  - Enable HTTPS and set `server.servlet.session.cookie.secure=true`.
  - Switch `spring.datasource.*` from H2 to PostgreSQL or MySQL and move database credentials to environment variables.
  - Enable CSRF protection (e.g., `CookieCsrfTokenRepository`) if exposing the app publicly.
