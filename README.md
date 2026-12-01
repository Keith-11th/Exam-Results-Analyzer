# Exam Results Analyzer

A full-stack web application that helps class teachers turn raw exam marks into class rankings, grades, class insights, and written learner comments. Built to replace hours of manual marking summaries.

It combines three languages, each with a clear job:

| Part | Technology | What it does |
|------|-----------|--------------|
| `backend/` | Java 17, Spring Boot 4, Spring Security, JPA + H2 | Handles teacher accounts and session auth, enforces Year 1–Year 7 and the 4 compulsory subjects, persists marks to disk, calculates totals, averages, grades and class positions, and exposes a REST API |
| `frontend/` | React 19, Vite | Professional teacher login/registration, Year 1–Year 7 switcher, organized 4-subject student entry form, ranked class table, individual printable reports, and class insights |
| `analytics/` | Python 3 (stdlib only) | Analyses each Year's class results via `--stdin` and writes a personalised comment for each learner |

For deep technical details (architecture diagram, database schema, security flow, and full API contracts), see [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md). For free cloud hosting on **Render + Neon PostgreSQL**, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Features

- **Teacher accounts, Default OTPs & data isolation** — Includes a seeded School Admin account (`admin@school.edu` / default OTP `School@2026` locally) that can create teacher accounts or reset passwords with a default one-time password (OTP). Any account using a default OTP is blocked from accessing class data until the user sets their own private password on first login. All passwords are BCrypt-hashed and each teacher only sees their own students
- **Separate rosters for Year 1 to Year 7** — Switch between `Year 1` through `Year 7` using the Class Year dropdown; each year has its own independent students, rankings, class insights, and reports
- **4 compulsory subjects** — Every student is evaluated across **Mathematics**, **English**, **Social Studies**, and **Science** (each scored `0` to `100`, total out of `400`)
- **Automatic Student IDs & organized input** — Enter a student's full name and 4 subject scores in one form with real-time Total, Average, and Grade preview; Student IDs (`Y1-001`, `Y2-001`, ...) are assigned automatically
- **Persistent database storage** — Teacher accounts (`users`), student records (`students`), and marks (`marks`) are persisted in an H2 file-backed database (`backend/data/examdb.mv.db`), surviving restarts
- **Downloadable PDF & printable reports** — Click any student row to view their report card with subject score bars and personalised comment, then click **Download PDF** (formatted A4 report card with signature lines) or **Print report**
- **Class insights** — Per-year class average, median average, pass rate (≥ 50%), hardest and easiest subject, compulsory subject performance (average, low, high, pass rate), grade spread, top performers, and learners/subjects needing attention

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
│       │   ├── ResultsController.java    Years, learners, marks, results & analysis API
│       │   ├── ResultsService.java       Year 1–7 scoping, 4-subject validation, ranking & seeding
│       │   ├── Mark.java / LearnerResult.java
│       │   ├── MarkEntity.java / MarkRepository.java
│       │   └── UserEntity.java / UserRepository.java
│       ├── main/resources/application.properties
│       └── test/java/com/examanalyzer/backend/
│           └── BackendApplicationTests.java   End-to-end auth, year isolation & Python tests
├── docs/
│   └── DOCUMENTATION.md           Detailed architecture, schema & API documentation
├── frontend/
│   ├── vite.config.js             Dev server proxy (/api -> http://localhost:8080)
│   └── src/
│       ├── authConfig.js          Adjustable login layout, branding & feature copy
│       ├── AuthPage.jsx / .css    Split-screen teacher login & registration UI
│       ├── App.jsx / .css         Year 1–7 dashboard, 4-subject form, rankings & reports
│       └── index.css              Central CSS theme variables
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
2. Pick a school year (`Year 1` through `Year 7`) in the top Year bar.
3. Add a student with their 4 compulsory subject scores (`Mathematics`, `English`, `Social Studies`, `Science`), or click **Load sample students** for that Year.
4. Click any student row to view and print their individual report card.

## Running tests & checks

**Backend integration tests** (runs against an isolated in-memory H2 database and tests auth, Year 1–7 isolation, 4 compulsory subjects, teacher isolation, and Python analysis):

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

### Authentication & Admin OTP Management

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/register` | Create a teacher account and start a session (`400` if invalid, `409` if email exists) |
| `POST` | `/api/auth/login` | Sign in with email and password/OTP (`401` on invalid credentials) |
| `GET` | `/api/auth/me` | Return `{ name, email, role, mustChangePassword }` (`401` if not signed in) |
| `POST` | `/api/auth/change-password` | Change password / replace default OTP (`mustChangePassword` becomes `false`) |
| `POST` | `/api/auth/logout` | Invalidate the current session |
| `GET` | `/api/admin/teachers` | *(Admin only)* List all accounts and password status (`Active` vs `OTP Pending`) |
| `POST` | `/api/admin/teachers` | *(Admin only)* Create a teacher with a default or custom temporary OTP |
| `POST` | `/api/admin/teachers/reset-otp` | *(Admin only)* Reset a teacher's password to a temporary OTP |

### Years, students, results & analysis

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/years` | Return student counts for `Year 1` through `Year 7` |
| `POST` | `/api/learners` | Add or update a student in a Year with all 4 compulsory subject scores (`0`–`100`) |
| `DELETE` | `/api/learners/{id}?year=Year 1` | Remove a student from the specified Year |
| `POST` | `/api/marks` | Add or update a single compulsory subject mark (`Year 1`–`Year 7`, `0`–`100`) |
| `POST` | `/api/sample-data?year=Year 1` | Load 5 sample students (4 subjects each) into the specified Year |
| `GET` | `/api/results?year=Year 1` | Ranked students for the specified Year (total `/400`, average, grade, position) |
| `GET` | `/api/results/{id}?year=Year 1` | One student's report in that Year (`404` if not found) |
| `GET` | `/api/analysis?year=Year 1` | Per-year class insights and learner comments generated by `analytics/analyze.py` |

Example body for `POST /api/learners`:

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

## How the three parts connect

1. The React app sends requests to `/api/...`, which Vite forwards to the Spring Boot API at `http://localhost:8080` along with the session cookie.
2. Spring Security authenticates the session and scopes every database query to the logged-in teacher's email and selected Year (`Year 1`–`Year 7`).
3. When `/api/analysis?year=...` is requested, Java serializes that Year's computed results to JSON and pipes them to `analytics/analyze.py --stdin`.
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

## Customizing the UI

- Edit `frontend/src/authConfig.js` to adjust login layout (`"split"` or `"centered"`), app title, badge, and feature bullets.
- Edit the `:root` CSS variables at the top of `frontend/src/index.css` to update brand colors, hero gradients, and border radii across the entire app.

## Known limitations

- H2 embedded file database is ideal for local or single-server use; multi-instance cloud deployments should switch to PostgreSQL or MySQL
- No password reset / email verification flow yet
- Single term per Year (multi-term history can be added in a future update)

## Ideas for the future

- Upload a Year's marks in bulk from a CSV file
- Multiple academic terms (Term 1, Term 2, Term 3) with progress comparisons
- Export full class summaries as PDF or Excel
- Cloud deployment (frontend on Cloudflare Pages / Vercel + Dockerized backend with PostgreSQL)

## Author

Keith Douglas Kirabo, software engineering student at Victoria University, Kampala.
