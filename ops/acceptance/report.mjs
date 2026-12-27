// Offline only. Keep test logs, screenshots and Playwright sessions outside the repository.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const dir = fs.realpathSync(process.argv[2]);
const relative = path.relative(root, dir);
assert(relative.startsWith(".." + path.sep) || path.isAbsolute(relative), "Choose a private directory outside the checkout");
const read = name => fs.readFileSync(path.join(dir, name), "utf8");
const ci = JSON.parse(read("ci.json"));
assert.match(ci.sha, /^[0-9a-f]{40}$/);
const logs = Object.fromEntries(["frontend", "backend", "mobile-static", "browser"].map(name => [name, read(name + ".log")]));
const php = [...logs.backend.matchAll(/Tests:\s+(\d+) passed \((\d+) assertions\)/g)];
const responsive = logs.frontend.match(/E2E Summary: (\d+) Passed, (\d+) Failed/);
const mobile = logs["mobile-static"].match(/(\d+) tests passed\./);
const cases = [...logs.browser.matchAll(/^([\w]+)-([\w-]+) (pass|fail) (\S+) (\d+)ms/gm)]
  .map(([, role, step, status, route, ms]) => ({ role, step, status, route, ms: Number(ms) }));
const suites = [
  ["Node", logs.frontend.match(/# pass (\d+)/)?.[1], logs.frontend.match(/# fail (\d+)/)?.[1]],
  ["Responsive assertions", responsive?.[1], responsive?.[2]],
  ["Laravel standard", php[0]?.[1], php[0] && 0],
  ["PostgreSQL feature", php[1]?.[1], php[1] && 0],
  ["Flutter", mobile?.[1], mobile && 0],
  ["Live browser steps", cases.filter(c => c.status === "pass").length, cases.filter(c => c.status === "fail").length]
];
assert(suites.every(([, a, b]) => Number.isInteger(Number(a)) && Number.isInteger(Number(b))) && cases.length, "Incomplete suite logs");
const sum = n => suites.reduce((a, row) => a + Number(row[n]), 0);
const warnings = logs.backend.match(/^\s*(?:WARN\s+Tests\\|Tests:.*warning)/gm)?.length || 0;
const notes = Object.values(logs).flatMap(log => log.split("\n").filter(line =>
  /##\[warning\]|DeprecationWarning|^W |initdb: warning:|WARNING:  no usable/.test(line)));
const audited = logs.frontend.includes("No known vulnerabilities found") &&
  logs.backend.match(/No security vulnerability advisories found\./g)?.length >= 2;
const verified = logs.browser.includes("HTTPS, FPM, protected paths, Redis, PostgreSQL and restore passed") &&
  logs.browser.includes("Browser database assertions passed");
const matrix = fs.readFileSync(path.join(root, "docs/phase-1-3/FEATURE_ACCEPTANCE_MATRIX.csv"), "utf8")
  .trim().split(/\r?\n/).slice(1).map(line => line.split(","));
assert(matrix.every(row => row.length === 4 && ["PASS","BLOCKED","FAIL","PENDING"].includes(row[2])));
const blocked = matrix.filter(row => row[2] === "BLOCKED").length;
const bugs = fs.readFileSync(path.join(root, "docs/phase-1-3/BUG_REGISTER.md"), "utf8")
  .split(/\r?\n/).filter(line => line.startsWith("| OPEN |")).map(line => line.split("|").slice(2, -1));
const jobsOK = Object.keys(logs).every(key => ci.jobs[key]?.result === "success" && ci.jobs[key].sha === ci.sha);
const verdict = !jobsOK || !verified || !audited || warnings || sum(2) || blocked || bugs.length ||
  matrix.some(row => row[2] === "FAIL") ? "FAIL" : "AUTOMATED PASS";
const e = x => String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const link = (url, name) => '<a href="' + e(url) + '">' + e(name) + '</a>';
const table = (headers, rows) => "<div class=wrap><table><thead><tr>" +
  headers.map(h => "<th>" + e(h) + "</th>").join("") + "</tr></thead><tbody>" +
  rows.map(row => "<tr>" + row.map(cell => "<td>" + cell + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
const stats = [[sum(1)+sum(2),"Executed"],[sum(1),"Passed"],[sum(2),"Failed"],[blocked,"Blocked scenarios"],
  [warnings,"PHP test warnings"],[audited ? 0 : "Unknown","Audit findings"]];
const roleRows = [...new Set(cases.map(c => c.role))].map(role => {
  const items = cases.filter(c => c.role === role);
  return [e(role), items.filter(c => c.status === "pass").length + " / " + items.length,
    e(items.map(c => c.step + (c.status === "fail" ? " ✕" : "")).join(" · ")),
    (items.reduce((n, c) => n + c.ms, 0)/1000).toFixed(1) + " s"];
});
const evidence = fs.readdirSync(path.join(dir,"local"), { recursive: true }).filter(name => /\.(png|zip|log|json|xml)$/.test(name)).sort();
const localLinks = evidence.map(name => link("local/" + name.split(path.sep).map(encodeURIComponent).join("/"), name)).join(" ");
const summary = { sha: ci.sha, suites, stats, verified, verdict };
const html = '<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
  '<title>AIN · Acceptance</title><style>body{background:#f3f6fa;color:#122441;font:16px/1.5 system-ui;margin:3% auto;width:min(1120px,94%)}' +
  'header{background:#102946;color:white;padding:24px;border-radius:14px}h1{margin:.25em 0}h2{margin:1.6em 0 .4em;font-size:1.25em}' +
  'b{color:#ffbe92}code{overflow-wrap:anywhere}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(136px,1fr));gap:10px;margin:18px 0}' +
  'article,.wrap,details{background:white;border:1px solid #dae3ed;border-radius:10px;overflow:auto}article,details{padding:14px}strong{font-size:30px;display:block}' +
  'table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:10px 14px;border-bottom:1px solid #edf1f6}th{color:#345477}a{color:#006660}summary{cursor:pointer}details a{display:inline-block;padding:6px}li{overflow-wrap:anywhere}</style>' +
  '<header>AIN / PHASE 1.3 · PRIVATE<h1>Release verdict &nbsp;<b>' + e(verdict) + '</b></h1><code>' + e(ci.sha) + '</code><p>' + e(ci.environment) +
  '</p>Human acceptance pending. Counts include repeated executions across databases. Blocked scenarios are outside the executed total.</header>' +
  '<section>' + stats.map(([n,label]) => '<article><strong>' + n + '</strong>' + label + '</article>').join("") + '</section>' +
  '<h2>Executed checks</h2>' + table(["Suite","Pass","Fail"],suites) +
  '<h2>CI evidence</h2>' + table(["Job","Outcome","Source"],Object.entries(ci.jobs).map(([name,j]) =>
    [e(name),e(j.result),link("https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/" + Number(j.run) + "/job/" + Number(j.id),"Actions") + " · " + link(name + ".log","Log extract")])) +
  '<details><summary>Infrastructure and tool warnings (' + notes.length + ' lines)</summary><ul>' + notes.map(n => '<li>' + e(n) + '</li>').join("") + '</ul></details>' +
  '<h2>Live journeys</h2>' + table(["Role or session","Steps passed","Observed actions","Time"],roleRows) +
  '<h2>Open issues</h2>' + table(["ID","Impact","Remaining work"],bugs.map(row => row.map(e))) +
  '<h2>Feature coverage</h2>' + table(["Area","Scenario","State","Evidence or gap"],matrix.map(row => row.map(e))) +
  '<h2>Private local evidence</h2><p>Separate Windows sessions including earlier failures. Excluded from candidate totals. Traces contain sensitive session data. Keep offline.</p><details><summary>Logs, screenshots and Playwright traces</summary>' + localLinks + '</details></html>';
fs.writeFileSync(path.join(dir, "index.html"), html);
console.log(JSON.stringify(summary));
