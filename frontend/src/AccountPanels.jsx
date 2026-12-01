import { useState } from "react";

export function ChangePasswordPanel({ onClose, onSuccess }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not update password.");
        return;
      }
      onSuccess("Your password has been updated.");
      onClose();
    } catch {
      setError("Cannot reach the backend.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card account-panel">
      <div className="section-head">
        <div>
          <h2>Change Password</h2>
          <p className="hint">Update your personal login password.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <form onSubmit={handleSubmit} className="inline-panel-form">
        <label className="form-field">
          <span>Current password</span>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </label>
        <label className="form-field">
          <span>New password (min. 8 characters)</span>
          <input
            type="password"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </label>
        <label className="form-field">
          <span>Confirm new password</span>
          <input
            type="password"
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </label>
        <div className="panel-submit-row">
          <button type="submit" disabled={busy}>
            {busy ? "Saving..." : "Update password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export function AdminTeachersPanel({
  teachers,
  defaultOtp,
  currentUserEmail,
  onReload,
  onClose,
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [temporaryOtp, setTemporaryOtp] = useState("");
  const [error, setError] = useState("");
  const [provisioned, setProvisioned] = useState(null);
  const [busy, setBusy] = useState(false);
  const [resettingEmail, setResettingEmail] = useState(null);

  async function handleCreateTeacher(e) {
    e.preventDefault();
    setError("");
    setProvisioned(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, temporaryOtp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create teacher account.");
        return;
      }
      setProvisioned(data);
      setName("");
      setEmail("");
      setTemporaryOtp("");
      await onReload();
    } catch {
      setError("Cannot reach the backend.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetOtp(targetEmail) {
    setError("");
    setProvisioned(null);
    setResettingEmail(targetEmail);
    try {
      const res = await fetch("/api/admin/teachers/reset-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not reset OTP.");
        return;
      }
      setProvisioned(data);
      await onReload();
    } catch {
      setError("Cannot reach the backend.");
    } finally {
      setResettingEmail(null);
    }
  }

  return (
    <section className="card account-panel">
      <div className="section-head">
        <div>
          <h2>Manage Teachers &amp; Default OTPs</h2>
          <p className="hint">
            New or reset accounts start with a temporary OTP (default:{" "}
            <strong className="mono">{defaultOtp || "School@2026"}</strong>) and
            must change it on first login.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {provisioned && (
        <div className="otp-callout">
          <strong>Temporary OTP ready for {provisioned.name}</strong>
          <p>
            Share these details with the teacher — they will be asked to choose
            a personal password as soon as they sign in:
          </p>
          <div className="otp-creds">
            <span>
              Email: <strong className="mono">{provisioned.email}</strong>
            </span>
            <span>
              Temporary OTP:{" "}
              <strong className="mono">{provisioned.temporaryOtp}</strong>
            </span>
          </div>
        </div>
      )}

      <form onSubmit={handleCreateTeacher} className="inline-panel-form">
        <label className="form-field">
          <span>Teacher full name</span>
          <input
            placeholder="e.g. Sarah Namazzi"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="form-field">
          <span>Teacher email</span>
          <input
            type="email"
            placeholder="sarah@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="form-field">
          <span>Temporary OTP (optional)</span>
          <input
            placeholder={`Leave blank for ${defaultOtp || "default OTP"}`}
            value={temporaryOtp}
            onChange={(e) => setTemporaryOtp(e.target.value)}
          />
        </label>
        <div className="panel-submit-row">
          <button type="submit" disabled={busy}>
            {busy ? "Creating..." : "Add teacher with OTP"}
          </button>
        </div>
      </form>

      <div className="table-wrap" style={{ marginTop: "16px" }}>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Password Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {teachers.map((t) => (
              <tr key={t.email}>
                <td>
                  <strong>{t.name}</strong>
                </td>
                <td className="mono">{t.email}</td>
                <td>
                  <span className="role-pill">{t.role}</span>
                </td>
                <td>
                  <span
                    className={
                      t.mustChangePassword
                        ? "status-pill status-pending"
                        : "status-pill status-active"
                    }
                  >
                    {t.mustChangePassword ? "OTP Pending" : "Personal Password"}
                  </span>
                </td>
                <td>
                  {t.email !== currentUserEmail ? (
                    <button
                      type="button"
                      className="btn-small"
                      disabled={resettingEmail === t.email}
                      onClick={() => handleResetOtp(t.email)}
                    >
                      {resettingEmail === t.email ? "Resetting..." : "Reset OTP"}
                    </button>
                  ) : (
                    <span className="hint">Current account</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
