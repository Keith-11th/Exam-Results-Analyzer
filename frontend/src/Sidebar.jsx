import { useState } from "react";

function ChevronIcon({ open }) {
  return (
    <svg
      className={open ? "sb-chevron open" : "sb-chevron"}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function getInitials(name) {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Sidebar({
  user,
  years,
  activeYear,
  yearCounts,
  activeSection,
  resultsCount,
  hasInsights,
  selectedStudentName,
  editingLocked,
  showAdminPanel,
  showChangePassword,
  mobileOpen,
  onCloseMobile,
  onSelectYear,
  onNavigateSection,
  onOpenAdminPanel,
  onOpenChangePassword,
  onLogout,
}) {
  const [openGroups, setOpenGroups] = useState({
    sections: true,
    years: true,
    admin: true,
    account: false,
  });

  const isAdmin = user.role === "ADMIN";

  function toggleGroup(key) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleSectionClick(sectionId) {
    onNavigateSection(sectionId);
    onCloseMobile();
  }

  function handleYearClick(year) {
    if (editingLocked) return;
    onSelectYear(year);
    onCloseMobile();
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={mobileOpen ? "sidebar open" : "sidebar"}
        aria-label="Workspace navigation"
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <svg
              className="sidebar-crest"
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
              <div className="sidebar-title">Results Analyzer</div>
              <span className="sidebar-role-tag">
                {isAdmin ? "Admin Portal" : "Teacher Portal"}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            ✕
          </button>
        </div>

        <nav className="sidebar-nav">
          {/* Dropdown 1: Workspace Sections */}
          <div className="sb-group">
            <button
              type="button"
              className="sb-group-toggle"
              aria-expanded={openGroups.sections}
              onClick={() => toggleGroup("sections")}
            >
              <span>Workspace Sections</span>
              <ChevronIcon open={openGroups.sections} />
            </button>

            {openGroups.sections && (
              <div className="sb-group-items">
                <button
                  type="button"
                  className={
                    activeSection === "section-add-student"
                      ? "sb-item active"
                      : "sb-item"
                  }
                  onClick={() => handleSectionClick("section-add-student")}
                >
                  <span className="sb-item-label">Add / Edit Student</span>
                </button>

                <button
                  type="button"
                  className={
                    activeSection === "section-insights"
                      ? "sb-item active"
                      : "sb-item"
                  }
                  onClick={() => handleSectionClick("section-insights")}
                  disabled={!hasInsights}
                  title={
                    hasInsights
                      ? "Jump to Class Insights"
                      : "Add students to view insights"
                  }
                >
                  <span className="sb-item-label">Class Insights</span>
                  {hasInsights && <span className="sb-dot" aria-hidden="true" />}
                </button>

                <button
                  type="button"
                  className={
                    activeSection === "section-ranking"
                      ? "sb-item active"
                      : "sb-item"
                  }
                  onClick={() => handleSectionClick("section-ranking")}
                >
                  <span className="sb-item-label">Class Ranking</span>
                  <span className="sb-badge">{resultsCount}</span>
                </button>

                <button
                  type="button"
                  className={
                    activeSection === "section-report"
                      ? "sb-item active"
                      : "sb-item"
                  }
                  onClick={() => handleSectionClick("section-report")}
                  disabled={!selectedStudentName}
                  title={
                    selectedStudentName
                      ? `Report Card: ${selectedStudentName}`
                      : "Click a student in Class Ranking first"
                  }
                >
                  <span className="sb-item-label">
                    {selectedStudentName
                      ? `Report: ${selectedStudentName.split(" ")[0]}`
                      : "Student Report Card"}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Dropdown 2: Class Years (Year 1 – Year 7) */}
          <div className="sb-group">
            <button
              type="button"
              className="sb-group-toggle"
              aria-expanded={openGroups.years}
              onClick={() => toggleGroup("years")}
            >
              <span>Class Years</span>
              <ChevronIcon open={openGroups.years} />
            </button>

            {openGroups.years && (
              <div className="sb-group-items">
                {years.map((year) => {
                  const count = yearCounts[year] ?? 0;
                  return (
                    <button
                      key={year}
                      type="button"
                      className={
                        year === activeYear ? "sb-item active" : "sb-item"
                      }
                      disabled={editingLocked}
                      onClick={() => handleYearClick(year)}
                    >
                      <span className="sb-item-label">{year}</span>
                      <span className="sb-badge">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dropdown 3: Administration (Admin Only) */}
          {isAdmin && (
            <div className="sb-group">
              <button
                type="button"
                className="sb-group-toggle"
                aria-expanded={openGroups.admin}
                onClick={() => toggleGroup("admin")}
              >
                <span>Administration</span>
                <ChevronIcon open={openGroups.admin} />
              </button>

              {openGroups.admin && (
                <div className="sb-group-items">
                  <button
                    type="button"
                    className={showAdminPanel ? "sb-item active" : "sb-item"}
                    onClick={() => {
                      onOpenAdminPanel();
                      onCloseMobile();
                    }}
                  >
                    <span className="sb-item-label">
                      Manage Teachers &amp; OTPs
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Dropdown 4: Account & Security */}
          <div className="sb-group">
            <button
              type="button"
              className="sb-group-toggle"
              aria-expanded={openGroups.account}
              onClick={() => toggleGroup("account")}
            >
              <span>Account &amp; Security</span>
              <ChevronIcon open={openGroups.account} />
            </button>

            {openGroups.account && (
              <div className="sb-group-items">
                <button
                  type="button"
                  className={showChangePassword ? "sb-item active" : "sb-item"}
                  onClick={() => {
                    onOpenChangePassword();
                    onCloseMobile();
                  }}
                >
                  <span className="sb-item-label">Change Password</span>
                </button>
                <button
                  type="button"
                  className="sb-item sb-item-danger"
                  onClick={() => {
                    onCloseMobile();
                    onLogout();
                  }}
                >
                  <span className="sb-item-label">Log out</span>
                </button>
              </div>
            )}
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="sb-avatar" aria-hidden="true">
            {getInitials(user.name)}
          </div>
          <div className="sb-user-info">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
        </div>
      </aside>
    </>
  );
}
