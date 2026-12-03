import { useEffect, useState } from "react";
import AuthPage from "./AuthPage";
import ForcePasswordChange from "./ForcePasswordChange";
import Sidebar from "./Sidebar";
import { AdminTeachersPanel, ChangePasswordPanel } from "./AccountPanels";
import { downloadStudentReportPdf } from "./exportReportPdf";
import "./App.css";

const API = "/api";

const YEARS = [
  "Year 1",
  "Year 2",
  "Year 3",
  "Year 4",
  "Year 5",
  "Year 6",
  "Year 7",
];

const SUBJECTS = [
  { key: "Mathematics", short: "Math" },
  { key: "English", short: "Eng" },
  { key: "Social Studies", short: "SST" },
  { key: "Science", short: "Sci" },
];

function emptyStudentForm() {
  return {
    name: "",
    scores: {
      Mathematics: "",
      English: "",
      "Social Studies": "",
      Science: "",
    },
  };
}

const emptyAuth = {
  name: "",
  email: "",
  password: "",
};

function previewGrade(avg) {
  if (avg >= 80) return "A";
  if (avg >= 70) return "B";
  if (avg >= 60) return "C";
  if (avg >= 50) return "D";
  if (avg >= 40) return "E";
  return "F";
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState(emptyAuth);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [activeYear, setActiveYear] = useState("Year 1");
  const [yearCounts, setYearCounts] = useState({});
  const [results, setResults] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyStudentForm);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [teachersList, setTeachersList] = useState([]);
  const [defaultOtp, setDefaultOtp] = useState("");
  const [activeSection, setActiveSection] = useState("section-add-student");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function expireSession() {
    setUser(null);
    setResults([]);
    setAnalysis(null);
    setYearCounts({});
    setSelectedId(null);
    setEditingId(null);
    setNotice("");
    setAuthError("Your session expired. Please sign in again.");
  }

  async function loadYearData(year) {
    const query = encodeURIComponent(year);
    try {
      const [resultsRes, yearsRes] = await Promise.all([
        fetch(`${API}/results?year=${query}`),
        fetch(`${API}/years`),
      ]);
      if (resultsRes.status === 401 || yearsRes.status === 401) {
        expireSession();
        return;
      }
      if (!resultsRes.ok) {
        setError("Could not load results from the server.");
        return;
      }
      setResults(await resultsRes.json());
      if (yearsRes.ok) {
        const list = await yearsRes.json();
        const counts = {};
        for (const item of list) {
          counts[item.year] = item.learners;
        }
        setYearCounts(counts);
      }
      setError("");
    } catch {
      setError("Cannot reach the backend. Is it running on port 8080?");
      return;
    }

    try {
      const analysisRes = await fetch(`${API}/analysis?year=${query}`);
      setAnalysis(analysisRes.ok ? await analysisRes.json() : null);
    } catch {
      setAnalysis(null);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch(`${API}/auth/me`);
        if (!active) return;
        if (res.ok) {
          const me = await res.json();
          if (!active) return;
          setUser(me);
          setAuthError("");
          if (me.mustChangePassword) {
            return;
          }
          const query = encodeURIComponent("Year 1");
          const [resultsRes, yearsRes] = await Promise.all([
            fetch(`${API}/results?year=${query}`),
            fetch(`${API}/years`),
          ]);
          if (!active) return;
          if (resultsRes.ok) {
            setResults(await resultsRes.json());
            setError("");
          }
          if (yearsRes.ok) {
            const list = await yearsRes.json();
            const counts = {};
            for (const item of list) {
              counts[item.year] = item.learners;
            }
            setYearCounts(counts);
          }
          const analysisRes = await fetch(`${API}/analysis?year=${query}`).catch(
            () => null
          );
          if (!active) return;
          setAnalysis(
            analysisRes && analysisRes.ok ? await analysisRes.json() : null
          );
        } else {
          setUser(null);
        }
      } catch {
        if (!active) return;
        setUser(null);
        setAuthError("Cannot reach the backend. Is it running on port 8080?");
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  function handleYearSwitch(year) {
    if (year === activeYear) return;
    setActiveYear(year);
    setSelectedId(null);
    setEditingId(null);
    setForm(emptyStudentForm());
    setError("");
    setNotice("");
    loadYearData(year);
  }

  function handleAuthChange(e) {
    setAuthForm({ ...authForm, [e.target.name]: e.target.value });
  }

  function switchAuthMode(mode) {
    setAuthMode(mode);
    setAuthError("");
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      const endpoint = authMode === "register" ? "register" : "login";
      const res = await fetch(`${API}/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed. Please try again.");
        return;
      }
      setUser(data);
      setAuthForm(emptyAuth);
      setActiveYear("Year 1");
      setSelectedId(null);
      setEditingId(null);
      setForm(emptyStudentForm());
      setShowChangePassword(false);
      setShowAdminPanel(false);
      setError("");
      setNotice("");
      if (!data.mustChangePassword) {
        loadYearData("Year 1");
      }
    } catch {
      setAuthError("Cannot reach the backend. Is it running on port 8080?");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch(`${API}/auth/logout`, { method: "POST" });
    } catch {
      // Clear local state even if network call fails
    }
    setUser(null);
    setResults([]);
    setAnalysis(null);
    setYearCounts({});
    setSelectedId(null);
    setEditingId(null);
    setForm(emptyStudentForm());
    setShowChangePassword(false);
    setShowAdminPanel(false);
    setTeachersList([]);
    setError("");
    setNotice("");
    setAuthError("");
  }

  async function loadTeachers() {
    try {
      const res = await fetch(`${API}/admin/teachers`);
      if (res.status === 401) {
        expireSession();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setTeachersList(data.teachers || []);
        setDefaultOtp(data.defaultOtp || "");
      }
    } catch {
      setError("Could not load teacher accounts.");
    }
  }

  function handleToggleAdminPanel() {
    const next = !showAdminPanel;
    setShowAdminPanel(next);
    if (next) {
      setShowChangePassword(false);
      loadTeachers();
    }
  }

  function handleForcePasswordComplete(updatedUser) {
    setUser(updatedUser);
    setNotice("Your personal password has been saved.");
    loadYearData(activeYear);
  }

  function handleNavigateSection(sectionId) {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleOpenAdminFromSidebar() {
    setShowAdminPanel(true);
    setShowChangePassword(false);
    loadTeachers();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleOpenPasswordFromSidebar() {
    setShowChangePassword(true);
    setShowAdminPanel(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleNameChange(e) {
    setForm({ ...form, name: e.target.value });
  }

  function handleScoreChange(subjectKey, value) {
    setForm({
      ...form,
      scores: {
        ...form.scores,
        [subjectKey]: value,
      },
    });
  }

  function handleEditStudent(student, e) {
    e.stopPropagation();
    setEditingId(student.learnerId);
    setForm({
      name: student.name,
      scores: {
        Mathematics:
          student.subjects.Mathematics !== undefined
            ? String(student.subjects.Mathematics)
            : "",
        English:
          student.subjects.English !== undefined
            ? String(student.subjects.English)
            : "",
        "Social Studies":
          student.subjects["Social Studies"] !== undefined
            ? String(student.subjects["Social Studies"])
            : "",
        Science:
          student.subjects.Science !== undefined
            ? String(student.subjects.Science)
            : "",
      },
    });
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancelEdit() {
    setEditingId(null);
    setForm(emptyStudentForm());
    setError("");
  }

  async function handleDeleteStudent(student, e) {
    e.stopPropagation();
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `${API}/learners/${encodeURIComponent(student.learnerId)}?year=${encodeURIComponent(activeYear)}`,
        { method: "DELETE" }
      );
      if (res.status === 401) {
        expireSession();
        return;
      }
      if (!res.ok) {
        setError("Could not remove the student.");
        return;
      }
      if (selectedId === student.learnerId) setSelectedId(null);
      if (editingId === student.learnerId) handleCancelEdit();
      setNotice(`Removed ${student.name} (${student.learnerId}) from ${activeYear}.`);
      await loadYearData(activeYear);
    } catch {
      setError("Could not remove the student.");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const numericScores = {};
    for (const subj of SUBJECTS) {
      const raw = form.scores[subj.key];
      const num = Number(raw);
      if (raw === "" || Number.isNaN(num) || num < 0 || num > 100) {
        setError(`${subj.key} score must be a number between 0 and 100.`);
        return;
      }
      numericScores[subj.key] = num;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        name: form.name.trim(),
        className: activeYear,
        scores: numericScores,
      };
      if (editingId) {
        payload.learnerId = editingId;
      }

      const res = await fetch(`${API}/learners`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        expireSession();
        return;
      }
      if (res.status === 404) {
        setError(
          "Backend endpoint not found. Please restart the Spring Boot backend (mvnw spring-boot:run) so it loads the latest updates."
        );
        return;
      }
      const saved = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(saved.error || "Could not save the student marks.");
        return;
      }
      const action = editingId ? "Updated" : "Saved";
      setNotice(
        `${action} ${saved.name || form.name.trim()} in ${activeYear} (ID: ${saved.learnerId || editingId}).`
      );
      setForm(emptyStudentForm());
      setEditingId(null);
      await loadYearData(activeYear);
    } catch {
      setError("Could not save the student marks.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLoadSampleData() {
    setSeeding(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `${API}/sample-data?year=${encodeURIComponent(activeYear)}`,
        { method: "POST" }
      );
      if (res.status === 401) {
        expireSession();
        return;
      }
      if (!res.ok) {
        setError("Could not load sample data.");
        return;
      }
      setNotice(`Loaded 5 sample students into ${activeYear}.`);
      await loadYearData(activeYear);
    } catch {
      setError("Could not load sample data.");
    } finally {
      setSeeding(false);
    }
  }

  if (user === undefined) {
    return (
      <div className="session-loading">
        <div className="session-spinner" aria-hidden="true" />
        <span>Checking your session...</span>
      </div>
    );
  }

  if (user === null) {
    return (
      <AuthPage
        mode={authMode}
        form={authForm}
        error={authError}
        busy={authBusy}
        onModeChange={switchAuthMode}
        onChange={handleAuthChange}
        onSubmit={handleAuthSubmit}
      />
    );
  }

  if (user.mustChangePassword) {
    return (
      <ForcePasswordChange
        user={user}
        onComplete={handleForcePasswordComplete}
        onLogout={handleLogout}
      />
    );
  }

  const allScoresValid = SUBJECTS.every((s) => {
    const raw = form.scores[s.key];
    const num = Number(raw);
    return raw !== "" && !Number.isNaN(num) && num >= 0 && num <= 100;
  });
  const liveTotal = allScoresValid
    ? SUBJECTS.reduce((sum, s) => sum + Number(form.scores[s.key]), 0)
    : null;
  const liveAvg =
    liveTotal !== null
      ? Math.round((liveTotal / SUBJECTS.length) * 10) / 10
      : null;

  const totalAcrossAllYears = YEARS.reduce(
    (sum, y) => sum + (yearCounts[y] ?? 0),
    0
  );
  const selected = results.find((r) => r.learnerId === selectedId);
  const selectedAnalysis = analysis?.learners.find(
    (l) => l.learnerId === selectedId
  );
  const comment = selectedAnalysis?.comment;
  const summary = analysis?.summary;
  const subjectAlerts = analysis?.subjects
    ? SUBJECTS.filter(
        (s) => (analysis.subjects[s.key]?.below50?.length ?? 0) > 0
      ).map((s) => ({
        subject: s.key,
        names: analysis.subjects[s.key].below50,
      }))
    : [];

  return (
    <div className="dashboard-shell">
      <Sidebar
        user={user}
        years={YEARS}
        activeYear={activeYear}
        yearCounts={yearCounts}
        activeSection={activeSection}
        resultsCount={results.length}
        hasInsights={Boolean(summary && summary.learners > 0)}
        selectedStudentName={selected?.name || ""}
        editingLocked={Boolean(editingId)}
        showAdminPanel={showAdminPanel}
        showChangePassword={showChangePassword}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectYear={handleYearSwitch}
        onNavigateSection={handleNavigateSection}
        onOpenAdminPanel={handleOpenAdminFromSidebar}
        onOpenChangePassword={handleOpenPasswordFromSidebar}
        onLogout={handleLogout}
      />

      <div className="dashboard-main">
        <div className="app">
          <header className="header-bar">
            <div className="header-brand">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <line x1="4" y1="7" x2="20" y2="7" strokeLinecap="round" />
                  <line x1="4" y1="12" x2="20" y2="12" strokeLinecap="round" />
                  <line x1="4" y1="17" x2="20" y2="17" strokeLinecap="round" />
                </svg>
              </button>
              <svg
                className="header-crest"
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  width="36"
                  height="36"
                  rx="10"
                  fill="currentColor"
                  fillOpacity="0.16"
                />
                <path
                  d="M10 24V17M16 24V12M22 24V15M26 11L21 15L16 12L10 17"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div>
                <h1>Exam Results Analyzer</h1>
                <p>
                  Manage separate student rosters for Year 1 to Year 7 across the 4
                  compulsory subjects.
                </p>
              </div>
            </div>
            <div className="user-bar">
              <div className="user-meta">
                <strong>
                  {user.name}
                  {user.role === "ADMIN" && (
                    <span className="admin-badge">Admin</span>
                  )}
                </strong>
                <span>{user.email}</span>
              </div>
              <div className="user-actions">
                {user.role === "ADMIN" && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleToggleAdminPanel}
                  >
                    {showAdminPanel ? "Hide Teachers" : "Manage Teachers"}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setShowChangePassword((prev) => !prev);
                    setShowAdminPanel(false);
                  }}
                >
                  Password
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleLogout}
                >
                  Log out
                </button>
              </div>
            </div>
          </header>

      {showAdminPanel && user.role === "ADMIN" && (
        <AdminTeachersPanel
          teachers={teachersList}
          defaultOtp={defaultOtp}
          currentUserEmail={user.email}
          onReload={loadTeachers}
          onClose={() => setShowAdminPanel(false)}
        />
      )}

      {showChangePassword && (
        <ChangePasswordPanel
          onClose={() => setShowChangePassword(false)}
          onSuccess={(msg) => setNotice(msg)}
        />
      )}

      <section className="year-toolbar" aria-label="Select school year">
        <div className="year-toolbar-top">
          <div className="year-select-group">
            <label htmlFor="year-select">Class Year</label>
            <select
              id="year-select"
              className="year-dropdown"
              value={activeYear}
              onChange={(e) => handleYearSwitch(e.target.value)}
              disabled={Boolean(editingId)}
            >
              {YEARS.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div className="year-stats-bar">
            <span className="year-pill">{activeYear}</span>
            <span className="year-total-meta">
              {totalAcrossAllYears}{" "}
              {totalAcrossAllYears === 1 ? "student" : "students"} across all
              years
            </span>
          </div>
        </div>

        <div className="year-counts-strip" aria-label="Students per year">
          {YEARS.map((year) => {
            const count = yearCounts[year] ?? 0;
            const isActive = year === activeYear;
            return (
              <button
                key={year}
                type="button"
                className={
                  isActive ? "year-count-item active" : "year-count-item"
                }
                onClick={() => !editingId && handleYearSwitch(year)}
                disabled={Boolean(editingId)}
              >
                <span className="yc-label">{year}</span>
                <strong className="yc-num">{count}</strong>
              </button>
            );
          })}
        </div>
      </section>

      {error && <div className="error">{error}</div>}
      {notice && <div className="notice">{notice}</div>}

      <section id="section-add-student" className="card">
        <div className="section-head">
          <div>
            <h2>
              {editingId
                ? `Edit student marks — ${activeYear}`
                : `Add student to ${activeYear}`}
            </h2>
            <p className="hint">
              Student IDs are assigned automatically and saved to your database.
            </p>
          </div>
          <span className="id-badge">
            {editingId ? `Editing ID: ${editingId}` : "ID: Auto-assigned"}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="student-form">
          <div className="form-group-title">1. Student details</div>
          <div className="student-meta-single">
            <label className="form-field">
              <span>Student full name</span>
              <input
                name="name"
                placeholder="e.g. Aisha Nakato"
                value={form.name}
                onChange={handleNameChange}
                required
              />
            </label>
          </div>

          <div className="form-group-title">
            2. Compulsory subject marks (out of 100)
          </div>
          <div className="subjects-grid">
            {SUBJECTS.map((subj) => (
              <label key={subj.key} className="subject-box">
                <span>{subj.key}</span>
                <div className="score-input-wrap">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    placeholder="0–100"
                    value={form.scores[subj.key]}
                    onChange={(e) =>
                      handleScoreChange(subj.key, e.target.value)
                    }
                    required
                  />
                  <span className="score-suffix">/100</span>
                </div>
              </label>
            ))}
          </div>

          <div className="form-footer">
            <div className="live-preview">
              {liveTotal !== null ? (
                <>
                  <span>
                    Total: <strong>{liveTotal} / 400</strong>
                  </span>
                  <span>
                    Average: <strong>{liveAvg}%</strong>
                  </span>
                  <span className={`grade grade-${previewGrade(liveAvg)}`}>
                    Grade {previewGrade(liveAvg)}
                  </span>
                </>
              ) : (
                <span className="hint">
                  Enter all 4 subject scores to preview total, average and
                  grade.
                </span>
              )}
            </div>
            <div className="form-actions">
              {editingId && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleCancelEdit}
                >
                  Cancel edit
                </button>
              )}
              <button type="submit" disabled={saving}>
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update student marks"
                    : `Save to ${activeYear}`}
              </button>
            </div>
          </div>
        </form>
      </section>

      {summary && summary.learners > 0 && (
        <section id="section-insights" className="card">
          <div className="section-head">
            <h2>Class insights — {activeYear}</h2>
            <span className="hint">
              {summary.learners}{" "}
              {summary.learners === 1 ? "student" : "students"} analysed
            </span>
          </div>

          <div className="stats stats-grid-6">
            <div className="stat">
              <span>{activeYear} average</span>
              <strong>{summary.classAverage}%</strong>
            </div>
            <div className="stat">
              <span>Median average</span>
              <strong>{summary.medianAverage}%</strong>
            </div>
            <div className="stat stat-pass">
              <span>Pass rate (≥ 50%)</span>
              <strong>{summary.passRate}%</strong>
              <small>
                {summary.passedCount} of {summary.learners} passed
              </small>
            </div>
            <div className="stat">
              <span>Easiest subject</span>
              <strong>{summary.easiestSubject}</strong>
            </div>
            <div className="stat">
              <span>Hardest subject</span>
              <strong>{summary.hardestSubject}</strong>
            </div>
            <div className="stat">
              <span>Needs attention</span>
              <strong>{summary.needsAttention.length}</strong>
              <small>below 50% average</small>
            </div>
          </div>

          <h3>Compulsory subject performance</h3>
          <div className="subject-analytics-list">
            {SUBJECTS.filter((s) => analysis.subjects[s.key]).map((subj) => {
              const stat = analysis.subjects[subj.key];
              return (
                <div key={subj.key} className="subject-analytics-row">
                  <div className="bar-row">
                    <span className="bar-label">{subj.key}</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${stat.average}%` }}
                      />
                    </div>
                    <span className="bar-score">{stat.average}%</span>
                  </div>
                  <div className="subject-submeta">
                    <span>Low: {stat.lowest}</span>
                    <span>High: {stat.highest}</span>
                    <span>Pass rate: {stat.passRate}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          <h3>Grade spread</h3>
          <div className="grade-spread">
            {Object.entries(summary.gradeCounts)
              .sort()
              .map(([g, n]) => (
                <span key={g} className={`grade grade-${g}`}>
                  {g}: {n}
                </span>
              ))}
          </div>

          <div className="insights-split">
            <div className="insight-box insight-box--good">
              <h3>Top performers</h3>
              {summary.topPerformers && summary.topPerformers.length > 0 ? (
                <ul className="top-list">
                  {summary.topPerformers.map((p) => (
                    <li key={p.learnerId}>
                      <span>
                        <strong>#{p.position}</strong> {p.name}
                      </span>
                      <span className="top-score">
                        {p.average}%{" "}
                        <span className={`grade grade-${p.grade}`}>
                          {p.grade}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="hint">No student has reached 50% average yet.</p>
              )}
            </div>

            <div className="insight-box insight-box--warn">
              <h3>Needs attention</h3>
              {summary.needsAttention.length === 0 ? (
                <p className="hint">
                  No learner in {activeYear} is below 50% average.
                </p>
              ) : (
                <ul className="attention">
                  {summary.needsAttention.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
              {subjectAlerts.length > 0 && (
                <div className="subject-alerts">
                  <strong>Subject scores below 50%:</strong>
                  <ul>
                    {subjectAlerts.map((a) => (
                      <li key={a.subject}>
                        <span>{a.subject}:</span> {a.names.join(", ")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <section id="section-ranking" className="card">
        <div className="section-head">
          <h2>{activeYear} class ranking</h2>
          {results.length === 0 && (
            <button
              type="button"
              className="btn-secondary"
              onClick={handleLoadSampleData}
              disabled={seeding}
            >
              {seeding
                ? "Loading..."
                : `Load sample students for ${activeYear}`}
            </button>
          )}
        </div>

        {results.length === 0 ? (
          <p className="hint">
            No students recorded in {activeYear} yet. Add a student using the
            form above or load sample students to preview rankings and reports.
          </p>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>ID</th>
                    <th>Name</th>
                    {SUBJECTS.map((s) => (
                      <th key={s.key} title={s.key}>
                        {s.short}
                      </th>
                    ))}
                    <th>Total</th>
                    <th>Avg</th>
                    <th>Grade</th>
                    <th className="table-actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr
                      key={r.learnerId}
                      className={r.learnerId === selectedId ? "active" : ""}
                      onClick={() => setSelectedId(r.learnerId)}
                    >
                      <td>{r.position}</td>
                      <td className="mono">{r.learnerId}</td>
                      <td>
                        <strong>{r.name}</strong>
                      </td>
                      {SUBJECTS.map((s) => (
                        <td key={s.key}>
                          {r.subjects[s.key] !== undefined
                            ? r.subjects[s.key]
                            : "—"}
                        </td>
                      ))}
                      <td>{r.total}</td>
                      <td>{r.average}%</td>
                      <td>
                        <span className={`grade grade-${r.grade}`}>
                          {r.grade}
                        </span>
                      </td>
                      <td className="table-actions">
                        <button
                          type="button"
                          className="btn-small"
                          onClick={(e) => handleEditStudent(r, e)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-small btn-danger-soft"
                          onClick={(e) => handleDeleteStudent(r, e)}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">
              Click any student row to open their individual report card.
            </p>
          </>
        )}
      </section>

      {selected && (
        <section id="section-report" className="card report">
          <div className="section-head">
            <h2>
              Report Card: {selected.name} ({selected.className})
            </h2>
            <span className="mono">{selected.learnerId}</span>
          </div>
          <p>
            Position <strong>{selected.position}</strong> of {results.length}
            {" · "}Total <strong>{selected.total} / 400</strong>
            {" · "}Average <strong>{selected.average}%</strong>
            {" · "}Grade <strong>{selected.grade}</strong>
          </p>
          {SUBJECTS.filter((s) => selected.subjects[s.key] !== undefined).map(
            (subj) => {
              const score = selected.subjects[subj.key];
              return (
                <div key={subj.key} className="bar-row">
                  <span className="bar-label">{subj.key}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  <span className="bar-score">{score}</span>
                </div>
              );
            }
          )}
          {selectedAnalysis &&
            selectedAnalysis.strongest &&
            selectedAnalysis.strongest !== selectedAnalysis.weakest && (
              <div className="report-highlights">
                <span className="pill-good">
                  Strongest: {selectedAnalysis.strongest}
                </span>
                <span className="pill-warn">
                  Focus area: {selectedAnalysis.weakest}
                </span>
              </div>
            )}
          {comment && <p className="comment">{comment}</p>}
          <div className="report-actions">
            <button
              type="button"
              onClick={() =>
                downloadStudentReportPdf({
                  student: selected,
                  totalLearners: results.length,
                  classAverage: summary?.classAverage,
                  analysis: selectedAnalysis,
                  teacherName: user.name,
                })
              }
            >
              Download PDF
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => window.print()}
            >
              Print report
            </button>
          </div>
        </section>
      )}
        </div>
      </div>
    </div>
  );
}
