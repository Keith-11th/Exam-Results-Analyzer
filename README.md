# Exam Results Analyzer

A full-stack web application that helps teachers turn raw exam marks into class rankings, grades, class insights, and written learner comments. Built to replace hours of manual marking summaries.

It combines three languages, each with a clear job:

| Part | Technology | What it does |
|------|-----------|--------------|
| `backend/` | Java 17, Spring Boot 4, Spring Security, JPA + H2 | Handles teacher accounts and session auth, persists marks to disk, calculates totals, averages, grades and class positions, and exposes a REST API |
| `frontend/` | React 19, Vite | Teacher login/registration, mark entry form, ranked class table, individual printable reports, and class insights |
| `analytics/` | Python 3 (stdlib only) | Analyses the signed-in teacher's class results via `--stdin` and writes a personalised comment for each learner |

For deep technical details (architecture diagram, database schema, security flow, full API contracts, and deployment checklist), see [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md).

## Features

- **Teacher accounts & data isolation** — Register, sign in, and log out with BCrypt-hashed passwords and HTTP session cookies; each teacher only sees and manages their own learners' marks
- **Persistent storage** — Marks and teacher accounts are stored in an H2 file-backed database (`backend/data/examdb.mv.db`), so data survives backend restarts
- **Add or update marks** — Enter or update a learner's mark for any subject with validation (`0` to `100`)
- **One-click sample data** — New teacher accounts can load 5 sample learners to explore the app immediately
- **Automatic ranking & grading** — Totals, averages, grades (`A` to `F`), and tied class positions are calculated automatically
- **Individual printable reports** — Click any learner in the ranking table to view subject score bars, personalised comment, and print straight from the browser
- **Class insights** — Class average, hardest and easiest subject, subject average bars, grade spread, and learners needing attention (average below 50%)
- **Auto-written learner comments** — Highlights strongest and weakest subjects, compares against the class average, and recommends next steps

## Project structure

```text
exam-results-analyzer/
├── analytics/
│   └── analyze.py                 Python analysis and comment generator
├── backend/
│   ├── pom.xml                    Maven build (Spring Boot 4.2, JPA, Security, H2)
│   └── src/
│       ├── main/java/com/examanalyzer/backend/
│       │   ├── AuthController.java       Register, login, session check, logout
│       │   ├── SecurityConfig.java       Spring Security & BCrypt setup
│       │   ├── ResultsController.java    Marks, sample data, results & analysis API
│       │   ├── ResultsService.java       Totals, averages, grades, ranking & seeding
│       │   ├── Mark.java / LearnerResult.java
│       │   ├── MarkEntity.java / MarkRepository.java
│       │   └── UserEntity.java / UserRepository.java
│       ├── main/resources/application.properties
│       └── test/java/com/examanalyzer/backend/
│           └── BackendApplicationTests.java   End-to-end auth, isolation & Python tests
├── docs/
│   └── DOCUMENTATION.md           Detailed architecture, schema & API documentation
├── frontend/
│   ├── vite.config.js             Dev server proxy (/api -> http://localhost:8080)
│   └── src/
│       ├── App.jsx                Login/Register UI, dashboard, insights & reports
│       └── App.css                App styles and print layout
└── README.md
```

## Requirements

- **Java 17** or newer
- **Node.js 20** or newer
- **Python 3** (standard library only, nothing to install)

## How to run

You need two terminal windows: one for the backend and one for the frontend.

**1. Clone the project**

```bash
git clone https://github.com/Keith-11th/Exam-Results-Analyzer.git
cd Exam-Results-Analyzer
```

**2. Start the backend (terminal 1)**

```bash
cd backend
mvnw spring-boot:run
```

On macOS or Linux, use `./mvnw spring-boot:run`. Wait for `Started BackendApplication`. The API runs on `http://localhost:8080`.

> Start the backend from inside the `backend` folder so it finds the Python script at `../analytics/analyze.py` and stores the database in `backend/data/examdb.mv.db`.

**3. Start the frontend (terminal 2)**

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies all `/api` requests to `http://localhost:8080`, so session cookies work seamlessly on the same origin.

**4. Get started in the app**

1. Click **Create account** to register a teacher account (passwords must be at least 8 characters).
2. Add your first marks using the form, or click **Load sample data** to populate 5 sample learners.
3. Click any learner row to open and print their individual report.

## Running tests & checks

**Backend integration tests** (runs against an isolated in-memory H2 database and tests auth, teacher isolation, mark validation, and Python analysis):

```bash
cd backend
mvnw test
```

**Frontend lint & production build:**

```bash
cd frontend
npm run lint
npm run build
```

## API endpoints

All endpoints except `/api/auth/register`, `/api/auth/login`, and `/api/auth/logout` require an authenticated session cookie (`JSESSIONID`) and return `401 Unauthorized` if signed out.

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/register` | Create a teacher account and start a session (`400` if invalid, `409` if email exists) |
| `POST` | `/api/auth/login` | Sign in with email and password (`401` on invalid credentials) |
| `GET` | `/api/auth/me` | Return the signed-in teacher's `{ name, email }` (`401` if not signed in) |
| `POST` | `/api/auth/logout` | Invalidate the current session |

### Marks, results & analysis

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/marks` | Add or update one mark for the signed-in teacher (`score` must be `0`–`100`) |
| `POST` | `/api/sample-data` | Load 5 sample learners (15 marks) into the signed-in teacher's account |
| `GET` | `/api/results` | All learners for the signed-in teacher with total, average, grade, and position |
| `GET` | `/api/results/{id}` | One learner's report (`404` if not found for this teacher) |
| `GET` | `/api/analysis` | Class insights and learner comments generated by `analytics/analyze.py` |

Example body for `POST /api/marks`:

```json
{
  "learnerId": "L006",
  "name": "Grace Atim",
  "className": "Grade 7",
  "subject": "Math",
  "score": 74
}
```

## How the three parts connect

1. The React app sends requests to `/api/...`, which Vite forwards to the Spring Boot API at `http://localhost:8080` along with the session cookie.
2. Spring Security authenticates the session and scopes every database query to the logged-in teacher's email.
3. When `/api/analysis` is requested, Java serializes the signed-in teacher's computed results to JSON and pipes them to `analytics/analyze.py --stdin`.
4. Python computes class statistics and personalised comments and writes JSON to stdout.
5. Java returns that JSON directly to React for rendering.

If `python` is not recognised on your machine, change the `PYTHON` constant in `backend/src/main/java/com/examanalyzer/backend/ResultsController.java` to `py` (Windows) or `python3` (macOS/Linux).

## Grading scale

| Average | Grade |
|---------|-------|
| 80 and above | A |
| 70 to 79 | B |
| 60 to 69 | C |
| 50 to 59 | D |
| 40 to 49 | E |
| Below 40 | F |

The scale lives in `gradeFor` in `ResultsService.java` and can be adjusted to match any school's grading policy.

## Known limitations

- Positions are ranked by total marks across subjects (learners with different numbers of recorded subjects are still ordered by total)
- H2 embedded file database is ideal for local or single-server use, but production multi-instance deployments should switch to PostgreSQL or MySQL
- No password reset / email verification flow yet

## Ideas for the future

- Upload marks in bulk from a CSV file
- Delete or edit learner profiles and individual subject marks inline
- Per-class filtering and multiple academic terms
- Export full class summaries as PDF or Excel
- Switch database configuration to PostgreSQL for cloud deployment

## Author

Keith Douglas Kirabo, software engineering student at Victoria University, Kampala.
