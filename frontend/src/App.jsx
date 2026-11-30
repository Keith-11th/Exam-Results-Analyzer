import { useEffect, useState } from "react";
import "./App.css";

const API = "/api";

const emptyForm = {
  learnerId: "",
  name: "",
  className: "Grade 7",
  subject: "",
  score: "",
};

const emptyAuth = {
  name: "",
  email: "",
  password: "",
};

export default function App() {
  const [user, setUser] = useState(undefined);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState(emptyAuth);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [results, setResults] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [seeding, setSeeding] = useState(false);

  function expireSession() {
    setUser(null);
    setResults([]);
    setAnalysis(null);
    setSelectedId(null);
    setAuthError("Your session expired. Please sign in again.");
  }

  async function loadResults() {
    try {
      const res = await fetch(`${API}/results`);
      if (res.status === 401) {
        expireSession();
        return;
      }
      if (!res.ok) {
        setError("Could not load results from the server.");
        return;
      }
      setResults(await res.json());
      setError("");
    } catch {
      setError("Cannot reach the backend. Is it running on port 8080?");
      return;
    }

    try {
      const res = await fetch(`${API}/analysis`);
      setAnalysis(res.ok ? await res.json() : null);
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
          const resultsRes = await fetch(`${API}/results`);
          if (!active) return;
          if (resultsRes.ok) {
            setResults(await resultsRes.json());
            setError("");
          }
          const analysisRes = await fetch(`${API}/analysis`).catch(() => null);
          if (!active) return;
          setAnalysis(analysisRes && analysisRes.ok ? await analysisRes.json() : null);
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
      setSelectedId(null);
      setError("");
      loadResults();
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
    setSelectedId(null);
    setError("");
    setAuthError("");
  }

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const score = Number(form.score);
    if (score < 0 || score > 100 || Number.isNaN(score)) {
      setError("Score must be a number between 0 and 100.");
      return;
    }
    try {
      const res = await fetch(`${API}/marks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, score }),
      });
      if (res.status === 401) {
        expireSession();
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not save the mark.");
        return;
      }
      setForm({ ...emptyForm, className: form.className });
      setError("");
      loadResults();
    } catch {
      setError("Could not save the mark.");
    }
  }

  async function handleLoadSampleData() {
    setSeeding(true);
    setError("");
    try {
      const res = await fetch(`${API}/sample-data`, { method: "POST" });
      if (res.status === 401) {
        expireSession();
        return;
      }
      if (!res.ok) {
        setError("Could not load sample data.");
        return;
      }
      await loadResults();
    } catch {
      setError("Could not load sample data.");
    } finally {
      setSeeding(false);
    }
  }

  if (user === undefined) {
    return (
      <div className="app">
        <header>
          <h1>Exam Results Analyzer</h1>
          <p>Checking your session...</p>
        </header>
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="app auth-wrapper">
        <header className="auth-header">
          <h1>Exam Results Analyzer</h1>
          <p>Sign in to manage your class marks, rankings and learner reports.</p>
        </header>

        <section className="card auth-card">
          <div className="auth-tabs">
            <button
              type="button"
              className={authMode === "login" ? "tab active" : "tab"}
              onClick={() => switchAuthMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              className={authMode === "register" ? "tab active" : "tab"}
              onClick={() => switchAuthMode("register")}
            >
              Create account
            </button>
          </div>

          {authError && <div className="error">{authError}</div>}

          <form onSubmit={handleAuthSubmit} className="auth-form">
            {authMode === "register" && (
              <label>
                <span>Full name</span>
                <input
                  name="name"
                  placeholder="e.g. Keith Kirabo"
                  value={authForm.name}
                  onChange={handleAuthChange}
                  required
                />
              </label>
            )}
            <label>
              <span>Email</span>
              <input
                name="email"
                type="email"
                placeholder="teacher@school.edu"
                value={authForm.email}
                onChange={handleAuthChange}
                required
              />
            </label>
            <label>
              <span>Password</span>
              <input
                name="password"
                type="password"
                placeholder={
                  authMode === "register"
                    ? "At least 8 characters"
                    : "Enter your password"
                }
                minLength={authMode === "register" ? 8 : undefined}
                value={authForm.password}
                onChange={handleAuthChange}
                required
              />
            </label>
            <button type="submit" disabled={authBusy}>
              {authBusy
                ? authMode === "register"
                  ? "Creating account..."
                  : "Signing in..."
                : authMode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>
        </section>
      </div>
    );
  }

  const selected = results.find((r) => r.learnerId === selectedId);
  const comment = analysis?.learners.find(
    (l) => l.learnerId === selectedId
  )?.comment;
  const summary = analysis?.summary;

  return (
    <div className="app">
      <header className="header-bar">
        <div>
          <h1>Exam Results Analyzer</h1>
          <p>Enter marks, see class rankings and individual reports.</p>
        </div>
        <div className="user-bar">
          <div className="user-meta">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleLogout}
          >
            Log out
          </button>
        </div>
      </header>

      {error && <div className="error">{error}</div>}

      <section className="card">
        <h2>Add or update a mark</h2>
        <form onSubmit={handleSubmit} className="form">
          <input
            name="learnerId"
            placeholder="Learner ID (e.g. L006)"
            value={form.learnerId}
            onChange={handleChange}
            required
          />
          <input
            name="name"
            placeholder="Learner name"
            value={form.name}
            onChange={handleChange}
            required
          />
          <input
            name="className"
            placeholder="Class"
            value={form.className}
            onChange={handleChange}
            required
          />
          <input
            name="subject"
            placeholder="Subject"
            value={form.subject}
            onChange={handleChange}
            required
          />
          <input
            name="score"
            type="number"
            min="0"
            max="100"
            step="any"
            placeholder="Score /100"
            value={form.score}
            onChange={handleChange}
            required
          />
          <button type="submit">Save mark</button>
        </form>
      </section>

      {summary && summary.learners > 0 && (
        <section className="card">
          <h2>Class insights</h2>
          <div className="stats">
            <div className="stat">
              <span>Class average</span>
              <strong>{summary.classAverage}</strong>
            </div>
            <div className="stat">
              <span>Hardest subject</span>
              <strong>{summary.hardestSubject}</strong>
            </div>
            <div className="stat">
              <span>Easiest subject</span>
              <strong>{summary.easiestSubject}</strong>
            </div>
          </div>

          <h3>Subject averages</h3>
          {Object.entries(analysis.subjects).map(([subject, s]) => (
            <div key={subject} className="bar-row">
              <span className="bar-label">{subject}</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${s.average}%` }} />
              </div>
              <span className="bar-score">{s.average}</span>
            </div>
          ))}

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

          <h3>Needs attention</h3>
          {summary.needsAttention.length === 0 ? (
            <p className="hint">No learner is below 50% average.</p>
          ) : (
            <ul className="attention">
              {summary.needsAttention.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card">
        <div className="section-head">
          <h2>Class ranking</h2>
          {results.length === 0 && (
            <button
              type="button"
              className="btn-secondary"
              onClick={handleLoadSampleData}
              disabled={seeding}
            >
              {seeding ? "Loading..." : "Load sample data"}
            </button>
          )}
        </div>

        {results.length === 0 ? (
          <p className="hint">
            No marks recorded yet. Add your first mark above or load sample
            learners to try out the analyzer.
          </p>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Name</th>
                  <th>Class</th>
                  <th>Total</th>
                  <th>Average</th>
                  <th>Grade</th>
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
                    <td>{r.name}</td>
                    <td>{r.className}</td>
                    <td>{r.total}</td>
                    <td>{r.average}</td>
                    <td>
                      <span className={`grade grade-${r.grade}`}>
                        {r.grade}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">Click a row to open that learner's report.</p>
          </>
        )}
      </section>

      {selected && (
        <section className="card report">
          <h2>Report: {selected.name}</h2>
          <p>
            Position <strong>{selected.position}</strong> of {results.length}
            {" · "}Average <strong>{selected.average}</strong>
            {" · "}Grade <strong>{selected.grade}</strong>
          </p>
          {Object.entries(selected.subjects).map(([subject, score]) => (
            <div key={subject} className="bar-row">
              <span className="bar-label">{subject}</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${score}%` }} />
              </div>
              <span className="bar-score">{score}</span>
            </div>
          ))}
          {comment && <p className="comment">{comment}</p>}
          <button className="print" onClick={() => window.print()}>
            Print report
          </button>
        </section>
      )}
    </div>
  );
}
