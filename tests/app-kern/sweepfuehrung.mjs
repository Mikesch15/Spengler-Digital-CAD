// App-Test Sweep mit Führungsschiene und paralleler Ausrichtung: exakter Körper (ruled Loft durch die Pfad-Querschnitte) gegen das Netz
// node tests/app-kern/sweepfuehrung.mjs (nach node build.mjs)
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { extname, join, resolve } from "node:path";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] || "application/octet-stream" }); a.end(d); }).listen(process.env.PORT || 8779);
let fehler = 0; const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) fehler++; };
const b = await chromium.launch(), pr = [];
const profil = [{ id: "p1", typ: "skizze", name: "Profil", ebene: "YZ", elemente: [{ id: 1, art: "rechteck", a: [-5, -5], b: [5, 5] }], bedingungen: [] }];
const pfad = (pts, ebene = "XY") => ({ id: "w1", typ: "skizze", name: "Pfad", ebene, elemente: [{ id: 1, art: "linie", pts, geschlossen: false }], bedingungen: [] });
const schiene = (pts) => ({ id: "g1", typ: "skizze", name: "Schiene", ebene: "XY", elemente: [{ id: 1, art: "linie", pts, geschlossen: false }], bedingungen: [] });
const FAELLE = {
  "parallel, gerade": [...profil, pfad([[0, 0], [100, 50]]), { id: "sw", typ: "sweep", name: "Sweep", skizze: "p1", pfad: "L:w1:0", orientierung: "parallel" }],
  "parallel, Knick (Pfad in XZ)": [...profil, pfad([[0, 0], [100, 30], [160, 100]], "XZ"), { id: "sw", typ: "sweep", name: "Sweep", skizze: "p1", pfad: "L:w1:0", orientierung: "parallel" }],
  "Führungsschiene (Profil wächst)": [...profil, pfad([[0, 0], [100, 0]]), schiene([[0, 10], [100, 30]]), { id: "sw", typ: "sweep", name: "Sweep", skizze: "p1", pfad: "L:w1:0", fuehrung: "L:g1:0", orientierung: "senkrecht" }],
};
const lauf = async (fs, kern) => { const s = await b.newPage({ viewport: { width: 1280, height: 800 } }); s.on("pageerror", (e) => pr.push(e.message));
  await s.addInitScript(([d, k]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [{ id: "zink07", name: "Z", t: 0.7, ri: 1, k: 0.4, dichte: 7.2 }], ...(k ? { programm: { kern: "occt" } } : {}) })); }, [{ objekt: "T", nr: "1", zaehler: 20, features: fs }, kern]);
  await s.goto("http://localhost:" + (process.env.PORT || 8779) + "/index.html?test");
  if (kern) await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); else await s.waitForTimeout(1800);
  await s.waitForTimeout(500);
  const r = await s.evaluate(() => ({ st: document.getElementById("status").textContent, v: window.sdcadTest.koerper().filter((k) => k.fid === "sw").reduce((a, k) => a + Math.abs(k.volumen), 0), n: window.sdcadTest.koerper().filter((k) => k.fid === "sw").length, g: window.sdcadTest.genau("sw")?.klasse })); await s.close(); return r; };
for (const [name, fs] of Object.entries(FAELLE)) {
  const mesh = await lauf(fs, false), ex = await lauf(fs, true);
  ok(/Exakt aus dem CAD-Kern: 1 Körper/.test(ex.st) && ex.v > 0 && Math.abs(ex.v / mesh.v - 1) < 0.01, `${name}: exakter Körper ${ex.v.toFixed(0)} mm³ = Netz ${mesh.v.toFixed(0)} mm³ (Δ ${((ex.v / mesh.v - 1) * 100).toFixed(2)} %), ${ex.st.slice(0, 50)}`);
  ok(ex.g === "exact", `${name}: Genauigkeit «${ex.g}»`);
}
ok(pr.length === 0, "keine Seitenfehler " + pr.join(" | "));
await b.close(); srv.close();
console.log(fehler ? `${fehler} Fehler` : "Sweep Führungsschiene/parallel (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
