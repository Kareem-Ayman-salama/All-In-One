/**
 * Pure utility functions for Phase 1 platform stabilization:
 * - Quiz True/False normalization and CSV/Spreadsheet bulk import parsing
 * - Organization-type-aware workspace classification (corporate vs educational)
 * - WhatsApp contact phone sanitization (rejects missing/placeholder numbers)
 * - Role-based UI capability helpers
 * - Video progress calculation
 */

export function normalizeTrueFalseValue(value) {
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["true", "1", "t", "yes", "صح", "صحيح"].includes(normalized)) {
    return "true";
  }
  if (["false", "0", "f", "no", "خطأ", "خطا"].includes(normalized)) {
    return "false";
  }
  return "false";
}

export function parseQuizBulkCsv(csvText, labels = { trueLabel: "True", falseLabel: "False" }) {
  const lines = String(csvText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed = [];

  lines.forEach((line, idx) => {
    const delimiter = line.includes("\t") ? "\t" : line.includes("|") ? "|" : ",";
    const parts = line.split(delimiter).map((part) => part.trim());

    if (idx === 0 && (parts[0].toLowerCase().includes("question") || parts[0].includes("سؤال"))) {
      return;
    }

    if (parts.length < 3 || !parts[0]) {
      return;
    }

    const qText = parts[0];
    const rawType = parts[1].toLowerCase();
    const isTf = rawType.includes("tf") || rawType.includes("true") || rawType.includes("صح");

    if (isTf) {
      const normalizedAns = normalizeTrueFalseValue(parts[2]);
      parsed.push({
        id: `q-bulk-${idx + 1}`,
        questionText: qText,
        questionTextAr: qText,
        type: "true_false",
        options: [
          { id: "true", text: labels.trueLabel },
          { id: "false", text: labels.falseLabel }
        ],
        correctAnswer: normalizedAns,
        points: Math.max(1, Number(parts[3]) || 10)
      });
    } else {
      const opts = [];
      if (parts[2]) opts.push({ id: "A", text: parts[2] });
      if (parts[3]) opts.push({ id: "B", text: parts[3] });
      if (parts[4]) opts.push({ id: "C", text: parts[4] });
      if (parts[5]) opts.push({ id: "D", text: parts[5] });

      const rawAns = parts[6] ? parts[6].toUpperCase().trim() : "";
      const validIds = new Set(opts.map((o) => o.id));
      const correctAnswer = validIds.has(rawAns) ? rawAns : (opts[0]?.id || "A");
      const points = Math.max(1, Number(parts[7]) || 10);

      parsed.push({
        id: `q-bulk-${idx + 1}`,
        questionText: qText,
        questionTextAr: qText,
        type: "mcq",
        options: opts.length > 0 ? opts : [{ id: "A", text: "" }, { id: "B", text: "" }],
        correctAnswer,
        points
      });
    }
  });

  return parsed;
}

export function sanitizeWhatsAppPhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/[^\d]/g, "");
  if (digits.length < 8) {
    return null;
  }
  // Reject obvious placeholder numbers (e.g., 201000000000, 01000000000, or repeated digits)
  if (/^(20|0)?10{9}$/.test(digits) || /^0+$/.test(digits) || /^(\d)\1{7,}$/.test(digits)) {
    return null;
  }
  return digits;
}

export function isCorporateOrganization(organization) {
  return String(organization?.type || "").toLowerCase() === "company";
}

export function shouldShowUpgradeCta(user) {
  const role = String(user?.role || "").toLowerCase();
  return role !== "super-admin" && role !== "end-user" && role !== "student" && role !== "guardian";
}

export function computeVideoCompletion(watchedSeconds, totalDurationSeconds) {
  const watched = Math.max(0, Number(watchedSeconds) || 0);
  const total = Math.max(0, Number(totalDurationSeconds) || 0);
  if (total <= 0) {
    return { percentage: 0, isCompleted: false };
  }
  const percentage = Math.min(100, Math.round((watched / total) * 100));
  return {
    percentage,
    isCompleted: percentage >= 85
  };
}

export const CORPORATE_TENANT_NAV_IDS = new Set([
  "dashboard",
  "rooms",
  "files",
  "members",
  "invitations",
  "invoices",
  "subscription",
  "calendar",
  "meetings",
  "messages",
  "announcements",
  "tasks",
  "reports",
  "analytics",
  "security",
  "activity",
  "notifications",
  "settings"
]);

export const SOLO_INSTRUCTOR_NAV_IDS = new Set([
  "dashboard",
  "courses",
  "curriculum",
  "files",
  "members",
  "assignments",
  "quizzes",
  "attendance",
  "announcements",
  "certificates",
  "rooms",
  "batches",
  "calendar",
  "messages",
  "academyProfile",
  "reports",
  "analytics",
  "settings"
]);

export function isTenantNavItemVisible(itemId, { isCompany = false, soloInstructor = false } = {}) {
  if (isCompany) {
    return CORPORATE_TENANT_NAV_IDS.has(itemId);
  }
  if (soloInstructor) {
    return SOLO_INSTRUCTOR_NAV_IDS.has(itemId);
  }
  return true;
}

export function safeCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}
