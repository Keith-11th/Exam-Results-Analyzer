# Exam Results Analyzer — Technical Documentation

This document describes the architecture, data model, Year 1–7 & compulsory subject rules, authentication design, API contracts, frontend structure, Python analytics logic, testing strategy, and deployment notes for **Exam Results Analyzer**.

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
4. **Controllers & Services (`ResultsController.java`, `ResultsService.java`)** read `auth.getName()` (the signed-in teacher's normalized email) and scope all reads and writes exclusively to that teacher and the requested Year (`Year 1` through `Year 7`).
5. **Python Analytics (`analytics/analyze.py`)** is invoked as a subprocess by `GET /api/analysis?year=...` with the `--stdin` flag. Java writes the selected Year's computed results JSON to stdin and reads the JSON analysis from stdout (with a 20-second timeout).

---

## 2. Domain Rules: School Years & Compulsory Subjects

Defined centrally in `ResultsService.java`:

- **Allowed School Years (`YEARS`):** `Year 1`, `Year 2`, `Year 3`, `Year 4`, `Year 5`, `Year 6`, `Year 7`.
- **Compulsory Subjects (`COMPULSORY_SUBJECTS`):** `Mathematics`, `English`, `Social Studies`, `Science`.
- **Per-Year Student Isolation:**
  - Students are scoped by `(ownerEmail, className, learnerId)`.
  - Two different Years (for example `Year 1` and `Year 4`) can independently hold students with the same ID (`001`) without overwriting or colliding with each other.
  - Rankings, totals (`/400`), class averages, hardest/easiest subjects, grade counts, and Python-generated comments are computed separately for each Year.

---

## 3. Database Schema

The backend uses Spring Data JPA with Hibernate (`spring.jpa.hibernate.ddl-auto=update`) backed by an H2 embedded file database at `jdbc:h2:file:./data/examdb` (ignored by Git via `.gitignore`).

### `users` Table (`UserEntity`)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `BIGINT` | Primary key, auto-increment | Internal user ID |
| `email` | `VARCHAR` | `UNIQUE`, `NOT NULL` | Teacher's email (lowercased & trimmed), used as principal & owner key |
| `name` | `VARCHAR` | | Display name |
| `password_hash` | `VARCHAR` | | BCrypt hash of personal password or temporary OTP |
| `role` | `VARCHAR` | Default `TEACHER` | `ADMIN` (School Admin) or `TEACHER` |
| `must_change_password` | `BOOLEAN` | Default `false` | `true` for default/reset OTP accounts; blocks API access (`403`) until password is changed |

### `students` Table (`StudentEntity`)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `BIGINT` | Primary key, auto-increment | Internal row ID |
| `owner_email` | `VARCHAR` | `NOT NULL` | Teacher's email |
| `class_name` | `VARCHAR` | `NOT NULL` | School Year (`Year 1`–`Year 7`) |
| `learner_id` | `VARCHAR` | `NOT NULL`, unique per `(owner_email, class_name)` | Auto-assigned student ID (`Y1-001`, `Y4-001`, ...) |
| `name` | `VARCHAR` | `NOT NULL` | Student's full name |

### `marks` Table (`MarkEntity`)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `BIGINT` | Primary key, auto-increment | Internal mark row ID |
| `owner_email` | `VARCHAR` | | Email of the teacher who owns this mark |
| `learner_id` | `VARCHAR` | | Student identifier within the Year (e.g. `Y1-001`) |
| `name` | `VARCHAR` | | Student's full name |
| `class_name` | `VARCHAR` | `Year 1`–`Year 7` | School Year for this student |
| `subject` | `VARCHAR` | One of the 4 compulsory subjects | `Mathematics`, `English`, `Social Studies`, or `Science` |
| `score` | `DOUBLE` | `0.0` to `100.0` | Student's exam score |

### Upsert & Consistency Behaviour
When `ResultsService.saveLearnerMarks(...)` or `addMark(...)` runs, it upserts by `(ownerEmail, className, learnerId, subjectIgnoreCase)` and synchronizes the student's `name` across all their subject rows in that Year.

---

## 4. Authentication & Security Model

- **Password hashing:** `BCryptPasswordEncoder` (configured as a Spring bean in `SecurityConfig.java`). Raw passwords are never persisted or logged.
- **Session management:** `AuthController.signIn(...)` creates an authenticated `UsernamePasswordAuthenticationToken` with `ROLE_TEACHER`, stores it in a new `SecurityContext`, and persists it to the HTTP session via `HttpSessionSecurityContextRepository`.
- **Session cookie configuration (`application.properties`):**
  - `server.servlet.session.cookie.same-site=lax`
  - `server.servlet.session.timeout=8h`
- **Multi-teacher isolation:** Every repository query filters by `ownerEmail` from `Authentication.getName()`. Teachers cannot read, edit, or delete another teacher's students.
- **Logout:** `POST /api/auth/logout` invalidates the active `HttpSession` and clears `SecurityContextHolder`.

---

## 5. REST API Contract

### Authentication
- `POST /api/auth/register` — `{ name, email, password }` → `200 { name, email }` + `JSESSIONID` cookie (`400` validation error, `409` duplicate email).
- `POST /api/auth/login` — `{ email, password }` → `200 { name, email }` + `JSESSIONID` cookie (`401` invalid credentials).
- `GET /api/auth/me` — `200 { name, email }` or `401 Unauthorized`.
- `POST /api/auth/logout` — `200 OK`, invalidates session.

### `GET /api/years`
Returns student counts across all 7 Years for the signed-in teacher.

```json
[
  { "year": "Year 1", "learners": 5 },
  { "year": "Year 2", "learners": 0 },
  ...
  { "year": "Year 7", "learners": 0 }
]
```

### `POST /api/learners`
Adds or updates a student in a specific Year with all 4 compulsory subjects in one atomic request.

- **Request body:**
  ```json
  {
    "learnerId": "Y1-006",
    "name": "Grace Atim",
    "className": "Year 1",
    "scores": {
      "Mathematics": 78,
      "English": 82,
      "Social Studies": 75,
      "Science": 88
    }
  }
  ```
- **Validation:** `learnerId` and `name` non-blank; `className` in `Year 1`–`Year 7`; all 4 compulsory subjects present with scores `0 <= score <= 100`; rejects any non-compulsory subject.
- **Responses:** `200 OK` with updated `LearnerResult`, `400 Bad Request` with `{ "error": "..." }`, or `401 Unauthorized`.

### `DELETE /api/learners/{id}?year=Year 1`
Deletes all 4 subject marks for student `{id}` within the specified `year` only.

- **Responses:** `200 OK`, `400 Bad Request` if `year` is invalid, or `401 Unauthorized`.

### `POST /api/marks`
Single-mark upsert endpoint (validated against `Year 1`–`Year 7`, the 4 compulsory subjects, and `0 <= score <= 100`).

### `POST /api/sample-data?year=Year 1`
Seeds 5 sample students (each with `Mathematics`, `English`, `Social Studies`, and `Science` scores and IDs prefixed by Year, e.g. `Y1-001`..`Y1-005`) into the specified Year.

### `GET /api/results?year=Year 1`
Returns ranked `LearnerResult` objects for the specified Year, ordered by descending `total` (with tied positions shared and ties broken alphabetically by name). Subject maps always appear in canonical order: `Mathematics`, `English`, `Social Studies`, `Science`.

### `GET /api/results/{id}?year=Year 1`
Returns a single `LearnerResult` or `404 Not Found`.

### `GET /api/analysis?year=Year 1`
Runs `analytics/analyze.py --stdin` on the specified Year's results and returns:
- `summary`: `learners`, `classAverage`, `medianAverage`, `passedCount`, `passRate`, `hardestSubject`, `easiestSubject`, `gradeCounts`, `topPerformers`, and `needsAttention`
- `subjects`: per-subject `average`, `highest`, `lowest`, `passRate`, and `below50`
- `learners`: per-learner `strongest`, `weakest`, `strongestSubjects`, `weakestSubjects`, and tie-aware/single-learner-aware `comment`

`analytics/analyze.py` also supports `--file <path.json>` for standalone CLI testing.

---

## 6. Frontend Architecture

- **Theme Tokens (`frontend/src/index.css`):** Central `:root` CSS variables control brand colors, hero panel gradient, surfaces, borders, radii, and shadows.
- **Adjustable Login UI (`frontend/src/authConfig.js`, `AuthPage.jsx`, `AuthPage.css`):**
  - Split-screen layout on desktop (collapsing cleanly on mobile), configurable to `"centered"` via `AUTH_CONFIG.layout`.
  - Features segmented Sign in / Create account tabs, input icons, show/hide password toggle, live password strength meter, and accessible alerts.
- **Year 1–7 Dashboard (`frontend/src/App.jsx`, `App.css`):**
  - Top **Year switcher bar** (`Year 1`–`Year 7`) displaying live student counts per Year.
  - **2-section student input card:** Student details (`Year`, `Learner ID`, `Full name`) + 4 clearly boxed compulsory subject inputs (`Mathematics`, `English`, `Social Studies`, `Science`) + real-time Total `/400`, Average `%`, and Grade preview.
  - **Per-year Class insights**, **Per-year Class ranking table** (with subject columns, `Edit`, and `Remove` buttons), and **Printable Report Card** (`@media print` hides navigation, forms, and action buttons).

---

## 7. Testing & Verification

[BackendApplicationTests.java](../backend/src/test/java/com/examanalyzer/backend/BackendApplicationTests.java) runs against a real random-port Tomcat server and an isolated in-memory H2 database (`jdbc:h2:mem:testdb`, `create-drop`), verifying:
1. Unauthenticated `401` responses on protected routes.
2. Registration validation (`400`, `409`), session cookies, logout, and login.
3. Rejection of invalid years (`Grade 7`), non-compulsory subjects (`History`), and incomplete subject sets (`400`).
4. Independent rosters across `Year 1` and `Year 4` even when both reuse Learner ID `001`.
5. Accurate student counts from `GET /api/years`.
6. Per-year sample seeding (`Year 7`) and Python `analyze.py --stdin` analysis.
7. Per-year student deletion leaving other Years untouched.
8. Complete isolation between different teacher accounts.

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

## 8. Troubleshooting & Production Deployment Notes

- **`Could not run Python` error:** Ensure Python 3 is installed on `PATH` as `python` (or update `PYTHON` in `ResultsController.java` to `py` / `python3`).
- **Resetting local data:** Stop the backend and delete `backend/data/examdb.mv.db`.
- **Cloud deployment (Cloudflare Pages / Vercel + Docker Backend):**
  - Host `frontend/` on Cloudflare Pages or Vercel.
  - Package `backend/` + `analytics/` in a Docker container (Java 17 + Python 3) on Render, Railway, or Fly.io backed by PostgreSQL.
  - Configure `CORS` with `allowCredentials(true)`, HTTPS, `server.servlet.session.cookie.secure=true`, and `SameSite=None` (if frontend and backend are on different domains) or proxy `/api/*` under the same domain.
