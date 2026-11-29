// App-Test Quetschfalte + Falz (Nutzermodell): beide Flächenbleche exakt, Falzprofil mit 0°-Biegung (Segment der Länge 0) bricht den Kern nicht ab
// node tests/app-kern/quetschfalz.mjs (nach node build.mjs)
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { extname, join, resolve } from "node:path";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] || "application/octet-stream" }); a.end(d); }).listen(process.env.PORT || 8779);
let fehler = 0; const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) fehler++; };
const b = await chromium.launch(), pr = [];
let FID = "e1";
const lauf = async (fs, kern) => { const s = await b.newPage({ viewport: { width: 1280, height: 800 } }); s.on("pageerror", (e) => pr.push(e.message));
  await s.addInitScript(([d, k]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [{ id: "zink07", name: "Z", t: 0.7, ri: 1, k: 0.4, dichte: 7.2 }], ...(k ? { programm: { kern: "occt" } } : {}) })); }, [{ objekt: "T", nr: "1", zaehler: 20, features: fs }, kern]);
  await s.goto("http://localhost:" + (process.env.PORT || 8779) + "/index.html?test");
  if (kern) await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 240000 }).catch(() => {}); else await s.waitForTimeout(1800);
  await s.waitForTimeout(500);
  const r = await s.evaluate((FID) => ({ st: document.getElementById("status").textContent, v: window.sdcadTest.koerper().filter((k) => String(k.fid).split(":")[0] === FID).reduce((a, k) => a + Math.abs(k.volumen), 0), n: window.sdcadTest.koerper().filter((k) => String(k.fid).split(":")[0] === FID).length, g: window.sdcadTest.genau("bo")?.klasse, box: window.sdcadTest.meshListe(FID).map((m) => [m.mn, m.mx]) }), FID); await s.close(); return r; };
import { readFileSync as rf } from "node:fs";
const D = JSON.parse(rf("test/daten/app-quetschfalz.json", "utf8"));
const sx = await b.newPage({ viewport: { width: 1280, height: 800 } }); sx.on("pageerror", (e) => pr.push(e.message));
await sx.addInitScript((d) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: d.materialien, programm: { kern: "occt" } })); }, D);
await sx.goto("http://localhost:" + (process.env.PORT || 8779) + "/index.html?test");
await sx.waitForFunction(() => /Exakt aus dem CAD-Kern|als Netz/.test(document.getElementById("status").textContent), null, { timeout: 240000 }).catch(() => {});
await sx.waitForTimeout(500);
const r = await sx.evaluate(() => ({ st: document.getElementById("status").textContent, f16: window.sdcadTest.genau("f16")?.klasse, f38: window.sdcadTest.genau("f38")?.klasse, f41: window.sdcadTest.genau("f41")?.klasse }));
ok(/Exakt aus dem CAD-Kern: 2 Körper/.test(r.st) && !/als Netz/.test(r.st), `beide Flächenbleche exakt: ${r.st}`);
ok(r.f16 === "exact" && r.f38 === "exact" && r.f41 === "exact", `Genauigkeit Blech 1 «${r.f16}», Blech 2 «${r.f38}», Quetschfalte «${r.f41}»`);
ok(/Überschneidung/.test(r.st), "Durchdringungsschutz greift (Blech 2 wird am Flansch von Blech 1 zurückgeschnitten)");
ok(pr.length === 0, "keine Seitenfehler " + pr.join(" | "));
await b.close(); srv.close();
console.log(fehler ? `${fehler} Fehler` : "Quetschfalte + Falz (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
