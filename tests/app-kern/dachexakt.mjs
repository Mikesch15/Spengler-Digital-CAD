// App-Test Gebäude (Wände) exakt: Ringkörper aus vereinigten Wandplatten, flach analytisch, mit Satteldach gegen das Netz
// node tests/app-kern/dachexakt.mjs (nach node build.mjs)
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { extname, join, resolve } from "node:path";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] || "application/octet-stream" }); a.end(d); }).listen(process.env.PORT || 8779);
let fehler = 0; const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) fehler++; };
const b = await chromium.launch(), pr = [];
let FID = "g1";
const lauf = async (fs, kern) => { const s = await b.newPage({ viewport: { width: 1280, height: 800 } }); s.on("pageerror", (e) => pr.push(e.message));
  await s.addInitScript(([d, k]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [{ id: "zink07", name: "Z", t: 0.7, ri: 1, k: 0.4, dichte: 7.2 }], ...(k ? { programm: { kern: "occt" } } : {}) })); }, [{ objekt: "T", nr: "1", zaehler: 20, features: fs }, kern]);
  await s.goto("http://localhost:" + (process.env.PORT || 8779) + "/index.html?test");
  if (kern) await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); else await s.waitForTimeout(1800);
  await s.waitForTimeout(500);
  const r = await s.evaluate((FID) => ({ st: document.getElementById("status").textContent, v: window.sdcadTest.koerper().filter((k) => k.fid === FID).reduce((a, k) => a + Math.abs(k.volumen), 0), n: window.sdcadTest.koerper().filter((k) => k.fid === FID).length, g: window.sdcadTest.genau(FID)?.klasse }), FID); await s.close(); return r; };
const geb = { id: "g1", typ: "gebaeude", name: "Gebäude", breite: 10000, tiefe: 8000, traufhoehe: 3000, wandstaerke: 300, x: 0, z: 0 };
const dach = { id: "d1", typ: "dach", name: "Dach", gebaeude: "g1", form: "sattel", firstRichtung: "laengs", neigung: 35, neigung2: 35, ueberstandTraufe: 400, ueberstandOrtgang: 300 };
{ // ohne Dach: Ring aus vier Wänden, Ecken nicht doppelt gezählt
  const ex = await lauf([geb], true), soll = (10000 * 8000 - 9400 * 7400) * 3000;
  ok(/Exakt aus dem CAD-Kern: 1 Körper/.test(ex.st) && Math.abs(ex.v / soll - 1) < 1e-4, `flaches Gebäude: ${ex.v.toFixed(0)} mm³ = Ring ${soll} mm³, ${ex.st.slice(0, 60)}`);
  ok(ex.g === "exact", `Genauigkeit «${ex.g}»`);
}
{ // mit Satteldach: Ring + zwei Giebeldreiecke über der Traufe (Grundlinie 8000, Höhe 4000·tan 35°) · 300 mm
  const ex = await lauf([geb, dach], true), soll = (10000 * 8000 - 9400 * 7400) * 3000 + 2 * 0.5 * 8000 * 4000 * Math.tan(35 * Math.PI / 180) * 300;
  ok(/Exakt aus dem CAD-Kern/.test(ex.st) && Math.abs(ex.v / soll - 1) < 1e-3, `Satteldach: exakt ${ex.v.toFixed(0)} mm³ = Soll ${soll.toFixed(0)} mm³ (Δ ${((ex.v / soll - 1) * 100).toFixed(3)} %), ${ex.st.slice(0, 60)}`);
  ok(ex.g === "exact", `Satteldach: Genauigkeit «${ex.g}»`);
}
FID = "d1";
for (const [name, d] of [["Platte", { ...dach, darstellung: "platte" }], ["Aufbau (Sparren, Dämmung, Latten)", dach]]) {
  const mesh = await lauf([geb, d], false), ex = await lauf([geb, d], true);
  console.log(`  ${name}: Netz ${mesh.v.toFixed(0)} mm³ (${mesh.n} Netze), exakt ${ex.v.toFixed(0)} mm³ (${ex.n} Körper), ${ex.st.slice(0, 90)}`);
  ok(ex.v > 0 && ex.n >= 1 && Math.abs(ex.v / mesh.v - 1) < 0.01, `Dach ${name}: exaktes Volumen = Netz (Δ ${((ex.v / mesh.v - 1) * 100).toFixed(3)} %)`);
  ok(ex.g === "exact", `Dach ${name}: Genauigkeit «${ex.g}»`);
}
// Elemente, Gaube, Anschlussbleche: Volumen exakt = Netz
const el = { id: "e1", typ: "dachelement", name: "Fenster", dach: "d1", flaeche: 0, art: "fenster", velux: "MK04", b: 780, h: 978, x: 3000, y: 1500, hoehe: 1000 };
const luk = { id: "l1", typ: "lukarne", name: "Lukarne 1", dach: "d1", flaeche: 0, masse: "aufmass", art: "schlepp", bu: 1800, bo: 1800, hf: 1200, hL: 0, wL: 90, lL: 1700, hR: 0, wR: 90, lR: 1700, neigung: 30, wd: 150, dd: 250, x: 5000, y: 1200 };
const bl = { id: "b1", typ: "dachbleche", name: "Dachbleche", dach: "d1", material: "zink07" };
const eind = { id: "z1", typ: "eindeckung", name: "Eindeckung", dach: "d1" };
for (const [fid, name, fs] of [["z1", "Eindeckung", [geb, dach, eind]], ["e1", "Dachfenster", [geb, dach, el]], ["l1", "Lukarne", [geb, dach, luk]], ["b1", "Dachbleche", [geb, dach, bl]]]) {
  FID = fid; const mesh = await lauf(fs, false), ex = await lauf(fs, true);
  if (fid === "b1") { // Soll aus den Formen: Fläche senkrecht zur Normalen · 4 mm (unabhängig vom Anzeige-Netz)
    const s2 = await b.newPage(); s2.on("pageerror", (e) => pr.push(e.message));
    await s2.addInitScript((d) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [{ id: "zink07", name: "Z", t: 0.7, ri: 1, k: 0.4, dichte: 7.2 }] })); }, { objekt: "T", nr: "1", zaehler: 20, features: fs });
    await s2.goto("http://localhost:" + (process.env.PORT || 8779) + "/index.html?test"); await s2.waitForTimeout(1800);
    const formen = await s2.evaluate(() => window.sdcadTest.dachFormen("b1")); await s2.close();
    const soll = formen.reduce((a, f) => { let n = [0, 0, 0]; f.punkte.forEach((p, i) => { const q = f.punkte[(i + 1) % f.punkte.length]; n = [n[0] + p[1] * q[2] - p[2] * q[1], n[1] + p[2] * q[0] - p[0] * q[2], n[2] + p[0] * q[1] - p[1] * q[0]]; }); const l = Math.hypot(...f.normale), c = Math.abs(n[0] * f.normale[0] + n[1] * f.normale[1] + n[2] * f.normale[2]) / l / 2; return a + c * 4; }, 0);
    console.log(`  Soll aus Formen (Fläche ⟂ Normale · 4 mm): ${soll.toFixed(0)} mm³, ${formen.length} Formen`);
    ok(Math.abs(ex.v / soll - 1) < 1e-3, `Dachbleche: exaktes Volumen = Soll aus den Formen (Δ ${((ex.v / soll - 1) * 100).toFixed(3)} %)`);
    continue;
  }
  console.log(`  ${name}: Netz ${mesh.v.toFixed(0)} mm³ (${mesh.n}), exakt ${ex.v.toFixed(0)} mm³ (${ex.n}), ${ex.st.slice(0, 100)}`);
  ok(mesh.v > 0 && ex.v > 0 && Math.abs(ex.v / mesh.v - 1) < 0.01, `${name}: exaktes Volumen = Netz (Δ ${((ex.v / mesh.v - 1) * 100).toFixed(3)} %)`);
  ok(ex.g === "exact", `${name}: Genauigkeit «${ex.g}»`);
}
ok(pr.length === 0, "keine Seitenfehler " + pr.join(" | "));
await b.close(); srv.close();
console.log(fehler ? `${fehler} Fehler` : "Gebäude exakt (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
