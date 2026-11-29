// App-Test Bohrung, Rohr, Rippe, Skalieren exakt – Volumen gegen die analytische Rechnung
// node tests/app-kern/bohrungexakt.mjs (nach node build.mjs)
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
  if (kern) await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); else await s.waitForTimeout(1800);
  await s.waitForTimeout(500);
  const r = await s.evaluate((FID) => ({ st: document.getElementById("status").textContent, v: window.sdcadTest.koerper().filter((k) => String(k.fid).split(":")[0] === FID).reduce((a, k) => a + Math.abs(k.volumen), 0), n: window.sdcadTest.koerper().filter((k) => String(k.fid).split(":")[0] === FID).length, g: window.sdcadTest.genau("bo")?.klasse, box: window.sdcadTest.meshListe(FID).map((m) => [m.mn, m.mx]) }), FID); await s.close(); return r; };
const sk = (id, elemente) => ({ id, typ: "skizze", name: id, ebene: "XY", elemente, bedingungen: [] });
const blk = [sk("s1", [{ id: 1, art: "rechteck", a: [0, 0], b: [100, 60] }]), { id: "e1", typ: "extrusion", name: "Block", skizze: "s1", abstand: 40, richtung: "eine", vorgang: "neu" }, sk("sp", [{ id: 1, art: "punkt", p: [50, 30] }])];
const bo = (o) => ({ id: "bo", typ: "bohrung", name: "Bohrung", ziel: "e1", skizze: "sp", d: 10, durch: true, tiefe: 20, seite: "normale", dSenk: 16, tSenk: 5, winkel: 90, art: "einfach", ...o });
const V0 = 100 * 60 * 40, pi = Math.PI, r = 5, R = 8;
const kegelH = (R - r) / Math.tan(pi / 4), kegel = (pi * kegelH / 3) * (R * R + R * r + r * r);   // Kegelstumpf zwischen Radius R (Oberfläche) und r
const FAELLE = [
  ["durchgehend", bo({}), V0 - pi * r * r * 40],
  ["Sackloch 20 mm", bo({ durch: false, tiefe: 20 }), V0 - pi * r * r * 20],
  ["Zylindersenkung", bo({ art: "senkung" }), V0 - pi * r * r * 40 - pi * (R * R - r * r) * 5],
  ["Senkkegel 90°", bo({ art: "kegel" }), V0 - pi * r * r * 40 - (kegel - pi * r * r * kegelH)],
];
for (const [name, f, soll] of FAELLE) {
  const ex = await lauf([...blk, f], true);
  ok(/Exakt aus dem CAD-Kern/.test(ex.st) && Math.abs(ex.v / soll - 1) < 1e-4, `${name}: ${ex.v.toFixed(1)} mm³ = ${soll.toFixed(1)} (Δ ${((ex.v / soll - 1) * 100).toFixed(4)} %), ${ex.st.slice(0, 50)}`);
  ok(ex.g === "exact", `${name}: Genauigkeit «${ex.g}»`);
}
// Rohr (gerade, Wand 1), Rippe (gerade), Skalieren (Faktor 2, Ursprung)
const lin = (id, pts) => sk(id, [{ id: 2, art: "linie", pts, geschlossen: false }]);
const EX = [
  ["Rohr d 10, Wand 1, L 100", "ro", [lin("sr", [[0, 0], [100, 0]]), { id: "ro", typ: "rohr", name: "Rohr", skizze: "sr", kette: 0, d: 10, wand: 1, vorgang: "neu" }], pi * (25 - 16) * 100],
  ["Rippe 4 × 10, L 100", "ri", [lin("sr", [[0, 0], [100, 0]]), { id: "ri", typ: "rippe", name: "Rippe", skizze: "sr", kette: 0, dicke: 4, hoehe: 10, richtung: "eine", vorgang: "neu" }], (100 + 4) * 4 * 10],
  ["Skalieren ×2", "e1", [...blk, { id: "sk2", typ: "skalieren", name: "Skalieren", ziel: "e1", faktor: 2, mitte: "ursprung", kopie: false }], V0 * 8],
];
for (const [name, fid, fs, soll] of EX) {
  FID = fid; const ex = await lauf(fs, true);
  ok(/Exakt aus dem CAD-Kern/.test(ex.st) && Math.abs(ex.v / soll - 1) < 5e-3, `${name}: ${ex.v.toFixed(1)} mm³ = ${soll.toFixed(1)} (Δ ${((ex.v / soll - 1) * 100).toFixed(4)} %), ${ex.st.slice(0, 50)}`);
}
// Biegung an Linie (Flächenblech 200 × 100, Biegelinie x = 100): Körper und Lage wie im Netz
const sk0 = sk("sk", [{ id: 1, art: "rechteck", a: [0, 0], b: [200, 100] }]), fl = { id: "fl", typ: "flaeche", name: "Blech 1", skizze: "sk", material: "zink07", flaechen: [[10, 10]], kanten: {} };
const sb = sk("sb", [{ id: 2, art: "linie", pts: [[100, -10], [100, 110]], geschlossen: false }]);
const rpFall = { id: "rp", typ: "rip", name: "Rip", ziel: "fl", skizze: "sb", spalt: 1, blech: 0 };
for (const [name, winkel, richtung] of [["Biegung 90° vorne", 90, "vorne"], ["Biegung 60° hinten", 60, "hinten"], ["Biegung 135° vorne", 135, "vorne"]]) {
  const fs = [sk0, fl, sb, { id: "bi", typ: "biegung", name: "Biegung 1", ziel: "fl", skizze: "sb", winkel, radius: 0, richtung, blech: 0 }];
  FID = "fl"; const me = await lauf(fs, false), ex = await lauf(fs, true), bm = me.box[0], be = ex.box[0];
  const dm = Math.max(...[0, 1].flatMap((k) => bm[k].map((v, i) => Math.abs(v - be[k][i]))));
  ok(/Exakt aus dem CAD-Kern/.test(ex.st) && dm < 0.6 && Math.abs(ex.v / me.v - 1) < 0.01, `${name}: Lage Δ ${dm.toFixed(2)} mm, Volumen exakt ${ex.v.toFixed(0)} / Netz ${me.v.toFixed(0)}, ${ex.st.slice(0, 50)}`);
}
{ FID = "fl"; const ex = await lauf([sk0, fl, sb, rpFall], true); ok(/Exakt aus dem CAD-Kern: 1/.test(ex.st) && Math.abs(ex.v - 13930) < 1, `Rip: Schlitz im Blech exakt (${ex.v.toFixed(0)} mm³ = 13930), ${ex.st.slice(0, 60)}`); }
// Spirale: Volumen = π r² · Länge der Schraubenlinie; Lage (Box) wie das Netz
{
  const sp = { id: "sp1", typ: "spirale", name: "Feder", dm: 40, steigung: 10, windungen: 3, draht: 3, achse: "Y", x: 0, y: 0, z: 0, vorgang: "neu" };
  FID = "sp1"; const me = await lauf([sp], false), ex = await lauf([sp], true), L = Math.sqrt((Math.PI * 40) ** 2 + 100) * 3, soll = Math.PI * 1.5 * 1.5 * L;
  const dm = Math.max(...[0, 1].flatMap((k) => me.box[0][k].map((v, i) => Math.abs(v - ex.box[0][k][i]))));
  ok(/Exakt aus dem CAD-Kern: 1/.test(ex.st) && Math.abs(ex.v / soll - 1) < 3e-2 && dm < 0.6, `Spirale: ${ex.v.toFixed(1)} mm³ = ${soll.toFixed(1)}, Netz ${me.v.toFixed(1)}, Lage Δ ${dm.toFixed(2)} mm, ${ex.st.slice(0, 50)}`);
}
ok(pr.length === 0, "keine Seitenfehler " + pr.join(" | "));
await b.close(); srv.close();
console.log(fehler ? `${fehler} Fehler` : "Bohrung exakt (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
