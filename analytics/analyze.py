"""Exam Results Analyzer - Python analytics engine.

Reads a year's computed learner results from:
  - standard input (`--stdin`, used by the Spring Boot backend)
  - a local JSON file (`--file results.json`, for standalone CLI testing)
  - the local API endpoint (fallback)

Outputs structured JSON with class metrics, per-subject statistics,
top performers, attention alerts, and personalised learner comments.
"""

import json
import statistics
import sys
import urllib.request

API = "http://localhost:8080/api/results"
PASS_MARK = 50.0


def load_results():
    if "--stdin" in sys.argv:
        return json.loads(sys.stdin.buffer.read())
    if "--file" in sys.argv:
        idx = sys.argv.index("--file")
        if idx + 1 >= len(sys.argv):
            raise ValueError("Missing file path after --file")
        with open(sys.argv[idx + 1], "r", encoding="utf-8") as fh:
            return json.load(fh)
    with urllib.request.urlopen(API, timeout=10) as response:
        return json.load(response)


def format_list(items):
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    if len(items) == 2:
        return f"{items[0]} and {items[1]}"
    return ", ".join(items[:-1]) + f", and {items[-1]}"


def build_comment(r, best_subjects, weakest_subjects, class_avg, total):
    name_parts = (r.get("name") or "Student").strip().split()
    first = name_parts[0] if name_parts else "Student"
    avg = r["average"]
    grade = r["grade"]
    scores = r.get("subjects") or {}

    openings = {
        "A": f"{first} is performing excellently",
        "B": f"{first} is performing very well",
        "C": f"{first} is performing satisfactorily",
        "D": f"{first} is performing fairly but has room to improve",
        "E": f"{first} is performing below the expected level",
        "F": f"{first} is struggling and needs urgent support",
    }
    opening = openings.get(grade, f"{first} completed the exam")

    if total == 1:
        parts = [
            f"{opening}, with an average of {avg:g}% (grade {grade}) "
            f"as the only recorded learner in this year so far."
        ]
    else:
        parts = [
            f"{opening}, with an average of {avg:g}% (grade {grade}) "
            f"and position {r['position']} of {total}."
        ]

    if scores and best_subjects and weakest_subjects:
        best_score = scores[best_subjects[0]]
        weak_score = scores[weakest_subjects[0]]

        if best_score == weak_score:
            if len(scores) > 1:
                parts.append(
                    f"Consistent performance across all {len(scores)} subjects ({best_score:g} each)."
                )
        else:
            best_label = "Strongest subject" if len(best_subjects) == 1 else "Strongest subjects"
            weak_names = format_list(weakest_subjects)
            if weak_score >= 70:
                weak_text = f"Relatively weaker in {weak_names} ({weak_score:g}), though still strong."
            else:
                weak_text = f"Needs most support in {weak_names} ({weak_score:g})."
            parts.append(f"{best_label}: {format_list(best_subjects)} ({best_score:g}). {weak_text}")

    if total > 1:
        diff = round(avg - class_avg, 1)
        if diff > 0:
            parts.append(f"This is {diff:g} points above the class average.")
        elif diff < 0:
            parts.append(f"This is {abs(diff):g} points below the class average.")
        else:
            parts.append("This is exactly on the class average.")

    weak_score_val = scores[weakest_subjects[0]] if (scores and weakest_subjects) else avg
    if avg < PASS_MARK:
        parts.append("Recommend extra practice and a follow-up with the parent or guardian.")
    elif weak_score_val < PASS_MARK:
        parts.append(f"Focus revision on {format_list(weakest_subjects)}.")
    else:
        parts.append("Keep up the good work.")

    return " ".join(parts)


def analyze(results):
    if not results:
        return {"summary": {"learners": 0}, "subjects": {}, "learners": []}

    by_subject = {}
    below50_by_subject = {}
    for r in results:
        for subject, score in (r.get("subjects") or {}).items():
            by_subject.setdefault(subject, []).append(score)
            if score < PASS_MARK:
                below50_by_subject.setdefault(subject, []).append(r["name"])

    subject_stats = {}
    for s, vals in by_subject.items():
        passed_in_subject = sum(1 for v in vals if v >= PASS_MARK)
        subject_stats[s] = {
            "average": round(sum(vals) / len(vals), 1),
            "highest": max(vals),
            "lowest": min(vals),
            "passRate": round(passed_in_subject / len(vals) * 100, 1),
            "below50": below50_by_subject.get(s, []),
        }

    averages = [r["average"] for r in results]
    class_avg = round(sum(averages) / len(averages), 1)
    median_avg = round(float(statistics.median(averages)), 1)
    passed_count = sum(1 for a in averages if a >= PASS_MARK)
    pass_rate = round(passed_count / len(results) * 100, 1)

    if subject_stats:
        min_subj_avg = min(s["average"] for s in subject_stats.values())
        max_subj_avg = max(s["average"] for s in subject_stats.values())
        hardest_list = [s for s, st in subject_stats.items() if st["average"] == min_subj_avg]
        easiest_list = [s for s, st in subject_stats.items() if st["average"] == max_subj_avg]
        hardest = format_list(hardest_list)
        easiest = format_list(easiest_list)
    else:
        hardest = "—"
        easiest = "—"

    grade_counts = {}
    for r in results:
        grade_counts[r["grade"]] = grade_counts.get(r["grade"], 0) + 1

    top_performers = [
        {
            "learnerId": r["learnerId"],
            "name": r["name"],
            "average": r["average"],
            "grade": r["grade"],
            "position": r["position"],
        }
        for r in results[:3]
        if r["average"] >= PASS_MARK
    ]

    learners = []
    for r in results:
        scores = r.get("subjects") or {}
        if scores:
            max_val = max(scores.values())
            min_val = min(scores.values())
            best_subjects = [s for s, v in scores.items() if v == max_val]
            weakest_subjects = [s for s, v in scores.items() if v == min_val]
        else:
            best_subjects = []
            weakest_subjects = []

        learners.append({
            "learnerId": r["learnerId"],
            "name": r["name"],
            "strongest": format_list(best_subjects),
            "weakest": format_list(weakest_subjects),
            "strongestSubjects": best_subjects,
            "weakestSubjects": weakest_subjects,
            "comment": build_comment(r, best_subjects, weakest_subjects, class_avg, len(results)),
        })

    return {
        "summary": {
            "learners": len(results),
            "classAverage": class_avg,
            "medianAverage": median_avg,
            "passedCount": passed_count,
            "passRate": pass_rate,
            "hardestSubject": hardest,
            "easiestSubject": easiest,
            "gradeCounts": grade_counts,
            "topPerformers": top_performers,
            "needsAttention": [r["name"] for r in results if r["average"] < PASS_MARK],
        },
        "subjects": subject_stats,
        "learners": learners,
    }


if __name__ == "__main__":
    try:
        data = load_results()
    except Exception as exc:
        print(f"Could not load results: {exc}", file=sys.stderr)
        sys.exit(1)
    print(json.dumps(analyze(data)))
