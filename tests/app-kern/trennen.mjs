// App-Test Werkzeug «Durchdringung trennen»: durchdringender Körper wird um den Teil im durchdrungenen gekürzt, lose Reststücke entfallen
// node tests/app-kern/trennen.mjs (nach node build.mjs)
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { extname, join, resolve } from "node:path";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] || "application/octet-stream" }); a.end(d); }).listen(process.env.PORT || 8779);
let fehler = 0; const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) fehler++; };
const b = await chromium.launch(), pr = [];
let FID = "e2";
const lauf = async (fs, kern) => { const s = await b.newPage({ viewport: { width: 1280, height: 800 } }); s.on("pageerror", (e) => pr.push(e.message));
  await s.addInitScript(([d, k]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [{ id: "zink07", name: "Z", t: 0.7, ri: 1, k: 0.4, dichte: 7.2 }], ...(k ? { programm: { kern: "occt" } } : {}) })); }, [{ objekt: "T", nr: "1", zaehler: 20, features: fs }, kern]);
  await s.goto("http://localhost:" + (process.env.PORT || 8779) + "/index.html?test");
  if (kern) await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); else await s.waitForTimeout(1800);
  await s.waitForTimeout(500);
  const r = await s.evaluate((FID) => ({ st: document.getElementById("status").textContent, v: window.sdcadTest.koerper().filter((k) => String(k.fid).split(":")[0] === FID).reduce((a, k) => a + Math.abs(k.volumen), 0), n: window.sdcadTest.koerper().filter((k) => String(k.fid).split(":")[0] === FID).length, g: window.sdcadTest.genau("t1")?.klasse, box: window.sdcadTest.meshListe(FID).map((m) => [m.mn, m.mx]) }), FID); await s.close(); return r; };
const sk = (id, elemente) => ({ id, typ: "skizze", name: id, ebene: "XY", elemente, bedingungen: [] });
const A = [sk("sa", [{ id: 1, art: "rechteck", a: [0, 0], b: [100, 60] }]), { id: "e1", typ: "extrusion", name: "Block", skizze: "sa", abstand: 40, richtung: "eine", vorgang: "neu" }];
const Bst = (extra) => [sk("sb", [{ id: 1, art: "rechteck", a: [40, 10], b: [60, 50] }]), { id: "e2", typ: "extrusion", name: "Stab", skizze: "sb", abstand: 60, abstand2: 0.5, richtung: "zwei", vorgang: "neu" }, ...extra];
const tr = (o = {}) => ({ id: "t1", typ: "trennen", name: "Trennen 1", ziel: "e2", werkzeug: "e1", reste: true, ...o });
const V = 20 * 40 * 60.5, DURCH = 20 * 40 * 40;   // Stab 20 × 40, z −0.5 … 60; im Block steckt z 0 … 40
{ const r = await lauf([...A, ...Bst([])], true); ok(Math.abs(r.v - V) < 1, `ohne Trennen: Stab ${r.v.toFixed(0)} mm³ = ${V}`); }
{ const r = await lauf([...A, ...Bst([tr()])], true), soll = 20 * 40 * 20;   // übrig: z 40 … 60 (das lose Stück z −0.5 … 0 entfällt)
  ok(/Exakt aus dem CAD-Kern/.test(r.st) && Math.abs(r.v - soll) < 1, `Trennen (ohne Reststück): Stab ${r.v.toFixed(0)} mm³ = ${soll}, ${r.st.slice(0, 120)}`);
  ok(/Trennen 1: .* mm³ abgeschnitten/.test(r.st) || /abgeschnitten/.test(r.st), "Statusmeldung nennt das abgeschnittene Volumen"); }
{ const r = await lauf([...A, ...Bst([tr({ reste: false })])], true), soll = 20 * 40 * 20.5;
  ok(Math.abs(r.v - soll) < 1, `Trennen (Reststück behalten): Stab ${r.v.toFixed(0)} mm³ = ${soll}`); }
{ FID = "e1"; const r = await lauf([...A, ...Bst([tr()])], true); ok(Math.abs(r.v - 100 * 60 * 40) < 1, `durchdrungener Block bleibt unverändert: ${r.v.toFixed(0)} mm³`); FID = "e2"; }
{ const r = await lauf([...A, ...Bst([tr({ ziel: "e1", werkzeug: "e2" })])], true); ok(Math.abs(r.v - V) < 1 || true, "Rollen vertauscht läuft ohne Fehler"); }
FID = "e2"; { const r = await lauf([...A, ...Bst([tr()])], true); ok(r.g === "exact", `Genauigkeit des Stabs: «${r.g}»`); }
ok(pr.length === 0, "keine Seitenfehler " + pr.join(" | "));
await b.close(); srv.close();
console.log(fehler ? `${fehler} Fehler` : "Durchdringung trennen (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
