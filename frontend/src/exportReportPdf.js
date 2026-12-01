import { jsPDF } from "jspdf";

const COMPULSORY_SUBJECTS = [
  "Mathematics",
  "English",
  "Social Studies",
  "Science",
];

function gradeForScore(score) {
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  if (score >= 50) return "D";
  if (score >= 40) return "E";
  return "F";
}

function gradeRgb(grade) {
  switch (grade) {
    case "A":
      return [22, 163, 74];
    case "B":
      return [101, 163, 13];
    case "C":
      return [202, 138, 4];
    case "D":
      return [234, 88, 12];
    default:
      return [220, 38, 38];
  }
}

export function downloadStudentReportPdf({
  student,
  totalLearners,
  classAverage,
  analysis,
  teacherName,
}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // Header banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 38, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("EXAM RESULTS ANALYZER", margin, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(191, 219, 254);
  doc.text("OFFICIAL STUDENT PERFORMANCE REPORT CARD", margin, 25);

  const dateLabel = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  doc.setFontSize(9.5);
  doc.text(`Issued: ${dateLabel}`, pageWidth - margin, 17, { align: "right" });
  doc.text(student.className, pageWidth - margin, 25, { align: "right" });

  // Student details card
  let y = 48;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 28, 3, 3, "FD");

  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("STUDENT NAME", margin + 6, y + 8);
  doc.text("STUDENT ID", margin + 88, y + 8);
  doc.text("CLASS YEAR", margin + 132, y + 8);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(student.name, margin + 6, y + 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(student.learnerId, margin + 88, y + 15);
  doc.text(student.className, margin + 132, y + 15);

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(9);
  doc.text(
    `Class Teacher: ${teacherName || "Class Teacher"}`,
    margin + 6,
    y + 23
  );
  if (classAverage !== undefined && classAverage !== null) {
    doc.text(
      `Class Average: ${classAverage}%`,
      pageWidth - margin - 6,
      y + 23,
      { align: "right" }
    );
  }

  // KPI Summary Strip (Total, Average, Position, Grade)
  y += 36;
  const boxGap = 4;
  const boxW = (contentWidth - boxGap * 3) / 4;
  const kpis = [
    { label: "TOTAL MARKS", value: `${student.total} / 400`, accent: [37, 99, 235] },
    { label: "AVERAGE", value: `${student.average}%`, accent: [37, 99, 235] },
    {
      label: "CLASS POSITION",
      value: `${student.position} of ${totalLearners}`,
      accent: [15, 23, 42],
    },
    { label: "FINAL GRADE", value: student.grade, accent: gradeRgb(student.grade) },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (boxW + boxGap);
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(219, 234, 254);
    doc.roundedRect(x, y, boxW, 20, 2.5, 2.5, "FD");

    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text(kpi.label, x + 4, y + 7);

    doc.setTextColor(...kpi.accent);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.text(kpi.value, x + 4, y + 15.5);
  });

  // Compulsory Subjects Table
  y += 30;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text("Compulsory Subject Results", margin, y);
  y += 5;

  // Table header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 9, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("Subject", margin + 4, y + 6);
  doc.text("Score (/100)", margin + 72, y + 6);
  doc.text("Grade", margin + 102, y + 6);
  doc.text("Performance Bar", margin + 122, y + 6);
  y += 9;

  const subjectKeys = COMPULSORY_SUBJECTS.filter(
    (s) => student.subjects[s] !== undefined
  );

  subjectKeys.forEach((subj, i) => {
    const score = Number(student.subjects[subj]);
    const subjGrade = gradeForScore(score);
    const rowH = 11;

    if (i % 2 === 0) {
      doc.setFillColor(255, 255, 255);
    } else {
      doc.setFillColor(248, 250, 252);
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, rowH, "FD");

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(subj, margin + 4, y + 7);

    doc.setFont("helvetica", "normal");
    doc.text(`${score}`, margin + 78, y + 7);

    const [gr, gg, gb] = gradeRgb(subjGrade);
    doc.setFillColor(gr, gg, gb);
    doc.roundedRect(margin + 102, y + 2.5, 11, 6, 1.5, 1.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(subjGrade, margin + 107.5, y + 6.7, { align: "center" });

    // Score bar
    const barX = margin + 122;
    const barW = 46;
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barX, y + 4, barW, 3.2, 1, 1, "F");
    doc.setFillColor(37, 99, 235);
    const fillW = Math.max(0, Math.min(100, score)) * (barW / 100);
    if (fillW > 0) {
      doc.roundedRect(barX, y + 4, fillW, 3.2, 1, 1, "F");
    }

    y += rowH;
  });

  // Strongest & Focus Area
  if (
    analysis &&
    analysis.strongest &&
    analysis.strongest !== analysis.weakest
  ) {
    y += 10;
    doc.setFontSize(9.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 101, 52);
    doc.text(`Strongest subject: ${analysis.strongest}`, margin, y);

    doc.setTextColor(146, 64, 14);
    doc.text(
      `Focus area: ${analysis.weakest}`,
      pageWidth - margin,
      y,
      { align: "right" }
    );
  }

  // Personalised Analytics Comment
  if (analysis?.comment) {
    y += 10;
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Teacher & Analytics Comment", margin, y);
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(analysis.comment, contentWidth - 12);
    const boxH = lines.length * 5.5 + 10;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, boxH, 2.5, 2.5, "FD");
    doc.setFillColor(37, 99, 235);
    doc.rect(margin, y, 2, boxH, "F");

    doc.setTextColor(30, 41, 59);
    doc.text(lines, margin + 7, y + 7.5);
    y += boxH + 8;
  } else {
    y += 12;
  }

  // Grading Scale Legend
  const scaleY = Math.max(y + 4, 232);
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("GRADING SCALE", margin, scaleY);
  doc.setFont("helvetica", "normal");
  doc.text(
    "A: 80–100   |   B: 70–79   |   C: 60–69   |   D: 50–59   |   E: 40–49   |   F: Below 40",
    margin,
    scaleY + 5
  );

  // Signature lines
  const sigY = Math.max(scaleY + 24, 266);
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, sigY, margin + 68, sigY);
  doc.line(pageWidth - margin - 68, sigY, pageWidth - margin, sigY);

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(9);
  doc.text("Class Teacher Signature", margin, sigY + 5);
  doc.text("Head Teacher Signature & Stamp", pageWidth - margin - 68, sigY + 5);

  const safeName = student.name.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "");
  const safeYear = student.className.replace(/[^a-z0-9]+/gi, "_");
  doc.save(`${safeName}_${safeYear}_Report.pdf`);
}
