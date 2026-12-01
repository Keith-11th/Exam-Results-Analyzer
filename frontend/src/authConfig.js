/**
 * Adjustable login page settings.
 * Change layout, branding text, or feature highlights here without touching React logic.
 */
export const AUTH_CONFIG = {
  layout: "split", // "split" (brand panel + form) or "centered" (single card)
  appName: "Exam Results Analyzer",
  badge: "Teacher Portal",
  heroTitle: "Turn raw exam marks into clear class insights.",
  heroSubtitle:
    "Record scores, compute automatic rankings, and generate printable learner reports with personalised feedback in seconds.",
  features: [
    {
      title: "Automatic Grading & Rankings",
      description: "Instant totals, averages, A–F grades, and tied class positions.",
    },
    {
      title: "Smart Class Analytics",
      description: "Spot hardest subjects, grade distribution, and learners needing support.",
    },
    {
      title: "Private Teacher Workspace",
      description: "Each account stays isolated with encrypted passwords and saved history.",
    },
  ],
  footerNote: "Exam Results Analyzer · Built for Educators",
};
