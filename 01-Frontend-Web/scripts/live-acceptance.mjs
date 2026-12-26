import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const { AIN_WEB, AIN_API, AIN_MAIL, AIN_LIVE_PASSWORD, AIN_EVIDENCE, AIN_ROLES } = process.env;
for (const url of [AIN_WEB, AIN_API, AIN_MAIL]) {
  assert.equal(new URL(url).hostname, "127.0.0.1", "Only isolated loopback services are supported");
}
assert(AIN_LIVE_PASSWORD?.length >= 20 && AIN_EVIDENCE);
const out = path.resolve(AIN_EVIDENCE);
assert(!out.startsWith(path.resolve("public")) && !out.startsWith(path.resolve("dist")));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.AIN_BROWSER_CHANNEL });
const roles = (AIN_ROLES || "public,super,owner,teacher,student,register,guardian,corporate,employee,admin,staff,second,solo").split(",");
const run = Date.now().toString(36);
const rows = [];
const button = (page, name) => page.getByRole("button", { name, exact: true }).first();
const submit = (page) => page.locator('form button[type="submit"]').first().click();
const file = (name) => path.join(out, name);

async function mailCode(email) {
  for (let i = 0; i < 25; i++) {
    const mail = await (await fetch(AIN_MAIL + "/api/v1/messages")).json();
    const item = mail.messages.find(m => m.To.some(to => to.Address === email));
    if (item) {
      const message = await (await fetch(AIN_MAIL + "/api/v1/message/" + item.ID)).json();
      const code = message.Text.match(/\b\d{6}\b/);
      if (code) return code[0];
    }
    await delay(500);
  }
  throw Error("Mailpit did not receive a verification code");
}

async function change(page, endpoint, action) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().startsWith(AIN_API + "/api/v1/") &&
      endpoint.test(new URL(r.url()).pathname) && ["POST", "PUT", "PATCH"].includes(r.request().method())),
    action()
  ]);
  const payload = await response.json();
  assert(response.ok(), endpoint + " returned " + response.status() + " " + (payload.error?.code || ""));
  return payload.data;
}

async function english(page, route = "/login") {
  await page.goto(AIN_WEB + route);
  const toggle = page.locator(".auth-language");
  if ((await toggle.innerText()).includes("English")) await toggle.click();
  await page.locator('html[dir="ltr"]').waitFor();
}

async function shell(page) {
  await page.locator("#workspace-navigation, .error-page, .error-card").first().waitFor({ state: "attached" });
  assert.equal(await page.locator(".error-page, .error-card").count(), 0, "Workspace failed to load");
  assert(await page.locator("#workspace-navigation a").count(), "No workspace links");
}

async function login(page, role) {
  const email = role + "@ain.test";
  await english(page);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(AIN_LIVE_PASSWORD);
  let result = await change(page, /\/auth\/login$/, () => submit(page));
  if (role === "super") {
    assert(result.mfaRequired, "Expected administrator MFA");
    await page.locator('[autocomplete="one-time-code"]').fill(await mailCode(email));
    result = await change(page, /\/auth\/login$/, () => submit(page));
  }
  assert.equal(result.user.email, email);
  const target = role === "super" ? "super-admin" :
    ["student", "employee", "guardian"].includes(role) ? "end-user" : "tenant-admin";
  assert.equal(result.user.role, target);
  await shell(page);
  assert(new URL(page.url()).pathname.startsWith("/" + target + "/"));
}

async function navigate(page, route) {
  const link = page.locator('a[href="' + route + '"]').first();
  if (!await link.isVisible()) {
    for (const control of await page.locator('.stitch-nav-group-header[aria-expanded="false"]').all()) {
      if (await control.isVisible()) await control.click();
      if (await link.isVisible()) break;
    }
  }
  await link.click();
  await page.waitForURL(AIN_WEB + route);
  await page.waitForLoadState("networkidle");
  await shell(page);
}

async function scenario(role) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const events = [];
  const errors = [];
  await context.route(/^https?:\/\/(?:fonts\.|cdn\.jsdelivr\.net|www\.google)/, route => route.abort());
  page.on("response", response => {
    if (response.url().startsWith(AIN_API + "/api/v1/") && response.request().method() !== "OPTIONS") {
      events.push([response.request().method(), new URL(response.url()).pathname, response.status()]);
    }
  });
  page.on("pageerror", error => errors.push(error.message.slice(0, 140)));
  async function check(name, fn) {
    const start = Date.now();
    const id = role + "-" + name;
    const row = { role, name, status: "pass", screenshot: id + ".png" };
    const offset = events.length;
    const before = errors.length;
    try {
      await fn();
      await page.waitForLoadState("networkidle");
      assert.deepEqual(errors.slice(before), []);
      assert.equal(events.slice(offset).filter(e => e[2] >= 400).length, 0, "Failed API request");
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Horizontal overflow");
    } catch (error) {
      row.status = "fail";
      row.reason = error.message.split("\n")[0].replaceAll(AIN_LIVE_PASSWORD, "[redacted]");
    }
    row.path = new URL(page.url()).pathname;
    row.durationMs = Date.now() - start;
    row.api = events.slice(offset);
    await page.screenshot({ path: file(row.screenshot), mask: [page.locator('input[type=password],input[autocomplete=one-time-code]')] });
    rows.push(row);
    fs.writeFileSync(file("live.json"), JSON.stringify(rows, null, 2));
    console.log(id, row.status, row.path, row.reason || "", row.api.filter(e => e[2] >= 400).map(e => [e[1].split("/").at(-1), e[2]]));
    return row.status === "pass";
  }

  let recording = false;
  async function trace() {
    await context.tracing.start({ screenshots: true, snapshots: true });
    recording = true;
  }
  try {
    if (role === "public") {
      await trace();
      await check("rtl", async () => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(AIN_WEB + "/login");
        await page.locator('html[dir="rtl"] .auth-form').waitFor();
        await page.keyboard.press("Tab");
        await submit(page);
        await page.getByRole("alert").first().waitFor();
      });
      await check("wesam", async () => {
        await page.goto(AIN_WEB + "/academies/wesam-nahw");
        await page.getByText(/وسام|Wesam/).first().waitFor();
        assert(events.some(e => e[1].includes("/public/academies") && e[2] === 200));
      });
      await check("practice", async () => {
        await page.goto(AIN_WEB + "/courses/nahw-from-foundations-to-mastery/journey");
        await page.getByText(/النحو|Grammar/).first().waitFor();
        await page.locator(".nahw-practice-options button").first().click();
        await page.locator(".nahw-practice-feedback").waitFor();
        assert(!events.some(e => e[0] === "POST"));
        await page.reload();
        await page.locator(".nahw-practice-feedback").waitFor();
      });
      return;
    }
    if (role === "register") {
      const registered = await check("verify", async () => {
        const email = "learner-" + run + "@ain.test";
        await english(page, "/create-account");
        await page.locator('[autocomplete="name"]').fill("QA Learner");
        await page.locator('input[type=email]').fill(email);
        for (const field of await page.locator('input[type=password]').all()) await field.fill(AIN_LIVE_PASSWORD);
        await page.locator("form input[type=checkbox]").check();
        await change(page, /\/auth\/register$/, () => submit(page));
        await page.locator('[autocomplete="one-time-code"]').fill(await mailCode(email));
        const verified = await change(page, /\/auth\/verify-email$/, () => submit(page));
        assert(verified.user.emailVerified && verified.user.email === email);
        await page.waitForURL("**/no-workspace");
      });
      if (registered) {
        await trace();
        await check("enrollment", async () => {
          await page.goto(AIN_WEB + "/courses/nahw-from-foundations-to-mastery");
          await page.locator('.course-booking-card a[href^="/booking/"]').click();
          const form = page.locator(".booking-form");
          await form.locator("input[name=phone]").fill("01000000000");
          await form.locator("input[type=checkbox]").check();
          await change(page, /\/public\/bookings$/, () => form.locator("button[type=submit]").click());
          await page.waitForURL("**/booking/success?**");
          await page.getByText("Free enrollment active").first().waitFor();
        });
      }
      return;
    }
    if (!await check("login", () => login(page, role))) return;
    await trace();
    await check("refresh", async () => {
      const url = page.url();
      await page.reload();
      await shell(page);
      assert.equal(page.url(), url);
    });
    await actions(role, page, check);
    await context.tracing.stop({ path: file(role + ".zip") });
    recording = false;
    await check("reauth", async () => {
      await page.locator(".stitch-profile").click();
      await page.locator(".account-logout").click();
      await page.waitForURL("**/login**");
      await login(page, role);
    });
  } finally {
    if (recording) await context.tracing.stop({ path: file(role + ".zip") });
    await context.close();
  }
}

async function actions(role, page, check) {
  const tenant = name => navigate(page, "/tenant-admin/" + name);
  if (role === "super") {
    await check("academy", async () => {
      await button(page, "New tenant").click();
      const form = page.locator("#create-tenant-form");
      await form.locator("input").nth(0).fill("QA Academy " + run);
      await form.locator("input").nth(1).fill("QA Director");
      await form.locator("input[type=email]").fill("director-" + run + "@ain.test");
      await form.locator("select").last().selectOption("pro");
      await change(page, /\/pilot-academies$/, () => page.locator('[form="create-tenant-form"]').click());
      await page.reload();
      await shell(page);
      await page.getByText("QA Academy " + run, { exact: true }).first().waitFor();
    });
  }
  if (role === "owner") {
    await check("profile", async () => {
      await tenant("academyProfile");
      const values = {
        nameAr: "أكاديمية الشمال", name: "QA North", slug: "qa-north",
        descriptionAr: "أكاديمية تعليمية لتدريس اللغة العربية والنحو للطلاب",
        description: "QA language education and grammar practice for learners.",
        email: "north@ain.test", phone: "+201000000000"
      };
      for (const [key, value] of Object.entries(values)) {
        await page.locator('.admin-settings-form [name="' + key + '"]').fill(value);
      }
      await change(page, /\/academy-profile$/, () => button(page, "Save Changes").click());
      await page.reload();
      await page.locator('.admin-settings-form [name="slug"]').waitFor();
      assert.equal(await page.locator('input[name="slug"]').inputValue(), values.slug);
    });
    await check("invite", async () => {
      await tenant("invitations");
      await button(page, "New Invite").click();
      const email = "instructor-" + run + "@ain.test";
      await page.locator('input[name=email]').fill(email);
      await page.locator('select[name=role]').selectOption("instructor");
      await change(page, /\/invitations$/, () => button(page, "Send Invitation").click());
      await page.reload();
      await page.getByText(email, { exact: true }).first().waitFor();
    });
  }
  if (role === "owner" || role === "solo") {
    await check("course", async () => {
      await tenant("courses");
      await button(page, "Create Course").click();
      const title = "Grammar review " + run + " " + role;
      await page.getByLabel("Course Title (English)").fill(title);
      await page.getByLabel("Course Title (Arabic)").fill("مراجعة النحو");
      await page.getByLabel("Short Description").fill("مراجعة قواعد اللغة العربية للمتدربين");
      await change(page, /\/courses$/, () => button(page, "Save as Draft").click());
      await page.getByText(title, { exact: true }).first().waitFor();
      await page.reload();
      await page.getByText(title, { exact: true }).first().waitFor();
    });
  }
  if (role === "corporate") {
    await check("room", async () => {
      assert.equal(await page.locator('a[href="/tenant-admin/courses"]').count(), 0);
      await tenant("rooms");
      await button(page, "Create room").click();
      const title = "QA Planning " + run;
      await page.locator("#create-room-form input").first().fill(title);
      await page.locator("#create-room-form input[type=checkbox]").uncheck();
      await change(page, /\/rooms$/, () => page.locator('[form="create-room-form"]').click());
      await page.reload();
      await page.getByText(title, { exact: true }).first().waitFor();
    });
    await check("invite", async () => {
      await tenant("members");
      await button(page, "Invite member").click();
      await page.locator("#invite-member-form input").first().fill("QA Colleague");
      await page.locator("#invite-member-form input[type=email]").fill("colleague-" + run + "@ain.test");
      await change(page, /\/invitations$/, () => page.locator('[form="invite-member-form"]').click());
      await page.locator("#invite-member-form").waitFor({ state: "hidden" });
    });
  }
  const views = {
    owner: ["reports"], teacher: ["curriculum", "assignments", "quizzes", "reports"],
    solo: ["curriculum", "reports"], staff: ["rooms"], admin: ["members"],
    second: ["rooms"], student: ["courses", "assignments", "quizzes", "certificates"],
    guardian: ["guardianAttendance"], employee: ["rooms"]
  };
  for (const view of views[role] || []) {
    await check(view, async () => {
      const prefix = ["student", "guardian", "employee"].includes(role) ? "/end-user/" : "/tenant-admin/";
      await navigate(page, prefix + view);
      assert(await page.locator("main").first().innerText());
      if (role === "second") assert(!/QA Planning|QA North/.test(await page.locator("body").innerText()));
    });
  }
}

try {
  for (const role of roles) await scenario(role);
} finally {
  await browser.close();
}
if (rows.some(row => row.status !== "pass")) process.exitCode = 1;
