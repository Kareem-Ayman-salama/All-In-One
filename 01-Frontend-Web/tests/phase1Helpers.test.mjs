import { createSessionRefresh } from "../src/services/sessionRefresh.js";
import { getOrCreateInstallationId, clearInstallationId } from "../src/services/devicePolicy.js";
import { readFileSync } from "node:fs";
import { canRead } from "../src/domain/workspaceReads.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  computeVideoCompletion,
  isCorporateOrganization,
  isTenantNavItemVisible,
  normalizeTrueFalseValue,
  parseQuizBulkCsv,
  safeCount,
  sanitizeWhatsAppPhone,
  shouldShowUpgradeCta
} from "../src/utils/phase1Helpers.js";
import { API_ERROR_CATALOG, getApiErrorMessage, isRetryableApiError } from "../src/services/apiErrors.js";

test("normalizeTrueFalseValue normalizes English, Arabic, numeric, and boolean inputs", () => {
  assert.equal(normalizeTrueFalseValue(true), "true");
  assert.equal(normalizeTrueFalseValue(false), "false");
  assert.equal(normalizeTrueFalseValue("True"), "true");
  assert.equal(normalizeTrueFalseValue("TRUE"), "true");
  assert.equal(normalizeTrueFalseValue("1"), "true");
  assert.equal(normalizeTrueFalseValue("صح"), "true");
  assert.equal(normalizeTrueFalseValue("صحيح"), "true");
  assert.equal(normalizeTrueFalseValue("False"), "false");
  assert.equal(normalizeTrueFalseValue("0"), "false");
  assert.equal(normalizeTrueFalseValue("خطأ"), "false");
  assert.equal(normalizeTrueFalseValue("خطا"), "false");
  assert.equal(normalizeTrueFalseValue("invalid"), "false");
});

test("parseQuizBulkCsv parses MCQ and True/False rows and skips headers", () => {
  const csv = [
    "Question,Type,Option A,Option B,Option C,Option D,Correct,Points",
    "Cairo is the capital of Egypt,tf,True,15",
    "الأرض مسطحة,صح,خطأ,5",
    "Which library powers AIN Web?,mcq,React,Vue,Angular,Svelte,A,20",
    "Tab\tmcq\tAlpha\tBeta\t\t\tZ\t0"
  ].join("\n");

  const parsed = parseQuizBulkCsv(csv, { trueLabel: "True", falseLabel: "False" });
  assert.equal(parsed.length, 4);

  assert.equal(parsed[0].type, "true_false");
  assert.equal(parsed[0].correctAnswer, "true");
  assert.equal(parsed[0].points, 15);
  assert.deepEqual(parsed[0].options, [
    { id: "true", text: "True" },
    { id: "false", text: "False" }
  ]);

  assert.equal(parsed[1].type, "true_false");
  assert.equal(parsed[1].correctAnswer, "false");
  assert.equal(parsed[1].points, 5);

  assert.equal(parsed[2].type, "mcq");
  assert.equal(parsed[2].correctAnswer, "A");
  assert.equal(parsed[2].points, 20);
  assert.equal(parsed[2].options.length, 4);

  // Invalid answer 'Z' falls back to first valid option 'A', points <= 0 falls back to 10
  assert.equal(parsed[3].type, "mcq");
  assert.equal(parsed[3].correctAnswer, "A");
  assert.equal(parsed[3].points, 10);
});

test("sanitizeWhatsAppPhone accepts real phone numbers and rejects placeholders", () => {
  assert.equal(sanitizeWhatsAppPhone("+20 101-234-5678"), "201012345678");
  assert.equal(sanitizeWhatsAppPhone("201000000000"), null);
  assert.equal(sanitizeWhatsAppPhone("01000000000"), null);
  assert.equal(sanitizeWhatsAppPhone("0000000000"), null);
  assert.equal(sanitizeWhatsAppPhone("1111111111"), null);
  assert.equal(sanitizeWhatsAppPhone("12345"), null);
  assert.equal(sanitizeWhatsAppPhone(""), null);
  assert.equal(sanitizeWhatsAppPhone(null), null);
});

test("isCorporateOrganization distinguishes company tenants from educational academies", () => {
  assert.equal(isCorporateOrganization({ type: "company" }), true);
  assert.equal(isCorporateOrganization({ type: "COMPANY" }), true);
  assert.equal(isCorporateOrganization({ type: "academy" }), false);
  assert.equal(isCorporateOrganization({ type: "training_center" }), false);
  assert.equal(isCorporateOrganization(null), false);
});

test("shouldShowUpgradeCta hides upgrade prompts from Super Admin, Students, End Users, and Guardians", () => {
  assert.equal(shouldShowUpgradeCta({ role: "super-admin" }), false);
  assert.equal(shouldShowUpgradeCta({ role: "end-user" }), false);
  assert.equal(shouldShowUpgradeCta({ role: "student" }), false);
  assert.equal(shouldShowUpgradeCta({ role: "guardian" }), false);
  assert.equal(shouldShowUpgradeCta({ role: "tenant-admin" }), true);
  assert.equal(shouldShowUpgradeCta({ role: "organization_owner" }), true);
});

test("computeVideoCompletion accurately computes percentage and 85% completion threshold", () => {
  assert.deepEqual(computeVideoCompletion(0, 0), { percentage: 0, isCompleted: false });
  assert.deepEqual(computeVideoCompletion(84, 100), { percentage: 84, isCompleted: false });
  assert.deepEqual(computeVideoCompletion(85, 100), { percentage: 85, isCompleted: true });
  assert.deepEqual(computeVideoCompletion(120, 100), { percentage: 100, isCompleted: true });
  assert.deepEqual(computeVideoCompletion(-10, 100), { percentage: 0, isCompleted: false });
});

test("isTenantNavItemVisible hides academic-only modules for corporate tenants while preserving academies and solo instructors", () => {
  assert.equal(isTenantNavItemVisible("dashboard", { isCompany: true }), true);
  assert.equal(isTenantNavItemVisible("rooms", { isCompany: true }), true);
  assert.equal(isTenantNavItemVisible("files", { isCompany: true }), true);
  assert.equal(isTenantNavItemVisible("security", { isCompany: true }), true);
  assert.equal(isTenantNavItemVisible("courses", { isCompany: true }), false);
  assert.equal(isTenantNavItemVisible("guardians", { isCompany: true }), false);
  assert.equal(isTenantNavItemVisible("academyProfile", { isCompany: true }), false);
  assert.equal(isTenantNavItemVisible("courses", { isCompany: false, soloInstructor: false }), true);
  assert.equal(isTenantNavItemVisible("guardians", { isCompany: false, soloInstructor: false }), true);
  assert.equal(isTenantNavItemVisible("guardians", { isCompany: false, soloInstructor: true }), false);
  assert.equal(isTenantNavItemVisible("courses", { isCompany: false, soloInstructor: true }), true);
  assert.equal(isTenantNavItemVisible("reports", { soloInstructor: true }), true);
});

test("safeCount prevents fabricated fallback values when room counts are zero or missing", () => {
  assert.equal(safeCount(0), 0);
  assert.equal(safeCount(undefined), 0);
  assert.equal(safeCount(null), 0);
  assert.equal(safeCount(-5), 0);
  assert.equal(safeCount("not-a-number"), 0);
  assert.equal(safeCount(12), 12);
  assert.equal(safeCount(7.9), 7);
});

test("API_ERROR_CATALOG includes bilingual retryable TIMEOUT error mapping", () => {
  assert.equal(Boolean(API_ERROR_CATALOG.TIMEOUT), true);
  assert.equal(isRetryableApiError({ code: "TIMEOUT" }), true);
  assert.match(getApiErrorMessage({ code: "TIMEOUT" }, "en"), /timed out|took too long/i);
  assert.match(getApiErrorMessage({ code: "TIMEOUT" }, "ar"), /استغرق الطلب/);
});

test("workspace reads require both the plan module and the active membership permission", () => {
  const guardian = { modules: ["rooms", "calendar"], permissions: ["events.view"] };
  const teacher = { modules: ["courses", "analytics"], permissions: ["courses.view"] };
  assert.equal(canRead(guardian, "rooms"), false);
  assert.equal(canRead(guardian, "events"), true);
  assert.equal(canRead(teacher, "quizzes"), true);
  assert.equal(canRead(teacher, "analytics"), false);
  assert.equal(canRead({ ...teacher, modules: [] }, "courses"), false);
  assert.equal(canRead(null, "courses"), false);
});

test("SEC-05 uses a resettable installation ID without canvas or hardware probes", () => {
  const storage = new Map();
  const browser = {
    getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key)
  };
  const first = getOrCreateInstallationId(browser);
  assert.ok(first);
  assert.equal(getOrCreateInstallationId(browser), first);
  clearInstallationId(browser);
  assert.notEqual(getOrCreateInstallationId(browser), first);
  for (const file of ["components/SecureContentProtectionWrapper.jsx", "services/devicePolicy.js"]) {
    const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /toDataURL|hardwareConcurrency|deviceMemory|getImageData/);
  }
});

test("Concurrent 401s rotate once and sign-out invalidates pending retries", async () => {
  let rotations = 0;
  let accepted = 0;
  let expired = 0;
  let release;
  const refresh = createSessionRefresh(
    () => new Promise(resolve => { rotations += 1; release = resolve; }),
    () => { accepted += 1; },
    () => { expired += 1; }
  );
  const snapshot = refresh.snapshot();
  const requests = Array.from({ length: 8 }, () => refresh.retry(snapshot));
  await Promise.resolve();
  assert.equal(rotations, 1);
  release({ accessToken: "rotated" });
  assert.deepEqual(await Promise.all(requests), Array(8).fill(true));
  assert.equal(await refresh.retry(snapshot), true);
  assert.equal(rotations, 1);
  const pending = refresh.retry(refresh.snapshot());
  await Promise.resolve();
  refresh.reset();
  release({ accessToken: "outdated" });
  assert.equal(await pending, false);
  assert.equal(await refresh.retry(snapshot), false);
  assert.equal(accepted, 1);
  assert.equal(expired, 0);
  const failed = refresh.retry(refresh.snapshot());
  await Promise.resolve();
  release(null);
  assert.equal(await failed, false);
  assert.equal(expired, 1);
});
