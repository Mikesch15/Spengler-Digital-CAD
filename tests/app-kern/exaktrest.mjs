// App-Test «alles exakt»: Dinge, die früher als Netz blieben – Schale ohne offene Seite (Hohlkörper), Blechprofile an verschobener Komponente,
// Muster/Spiegeln/Bewegen/Teilen an Blechprofilen. node tests/app-kern/exaktrest.mjs (nach node build.mjs)
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { extname, join, resolve } from "node:path";
import { ausAppZeile } from "../../kern/austausch.js"; import { erzeuge } from "../../kern/generator/index.js";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] || "application/octet-stream" }); a.end(d); }).listen(process.env.PORT || 8778);
let fehler = 0; const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) fehler++; };
const T = erzeuge(ausAppZeile(JSON.parse(readFileSync("test/daten/app-einlaufblech-98.json")))).teile, mat = { id: "z", name: "Z", t: 0.7, ri: 1, k: 0.4, dichte: 7.2 };
const pr = (id, o = {}) => ({ id, typ: "profil", name: "P" + id, start: T[1].start, zeilen: T[1].zeilen, material: "z", laenge: 2070, stueck: 1, richtung: "eine", ebene: "XY", ...o });
const R = (id, a, b) => ({ id, typ: "skizze", name: id, ebene: "XY", elemente: [{ id: 1, art: "rechteck", a, b }] }), E = (id, sk, abstand) => ({ id, typ: "extrusion", name: id, skizze: sk, abstand, richtung: "eine", vorgang: "neu" });
const FL = (id) => ({ id, typ: "flaeche", name: "Blech", skizze: "s1", material: "z", flaechen: [[50, 50]], kanten: {} });
const faelle = {
  flmuster: [R("s1", [0, 0], [100, 100]), FL("f1"), { id: "mu", typ: "kmuster", name: "M", ziel: "f1", art: "rechteck", richtung1: "A:X", anzahl: 3, abstand: 200, anzahl2: 1 }],
  flteilen: [R("s1", [0, 0], [100, 100]), FL("f1"), { id: "e1", typ: "ebene", name: "E", art: "versatz", ref: "YZ", abstand: 50 }, { id: "t1", typ: "teilen", name: "T", ziel: "f1", ebene: "e1", behalten: "beide" }],
  schale: [R("s", [0, 100], [100, 150]), E("e", "s", 20), { id: "h", typ: "schale", name: "Schale", ziel: "e", dicke: 2, offen: "keine" }],
  lage: [pr("a", { komponente: "K1" }), pr("b", { komponente: "K1", ebene: "XZ" })],
  muster: [pr("a"), { id: "mu", typ: "kmuster", name: "M", ziel: "a", art: "rechteck", richtung1: "A:X", anzahl: 1, abstand: 0, richtung2: "A:Z", anzahl2: 3, abstand2: 300 }],
  spiegeln: [pr("a"), { id: "sp", typ: "kspiegel", name: "S", ziel: "a", ebene: "XY" }],
  teilen: [pr("a"), { id: "e1", typ: "ebene", name: "E", art: "versatz", ref: "XY", abstand: 1000 }, { id: "t1", typ: "teilen", name: "T", ziel: "a", ebene: "e1", behalten: "beide" }],
};
const b = await chromium.launch(), prob = [], erg = {};
for (const [n, fs] of Object.entries(faelle)) {
  const s = await b.newPage({ viewport: { width: 1280, height: 800 } }); s.on("pageerror", (e) => prob.push(e.message));
  const doc = { objekt: "X", nr: "1", zaehler: 40, materialien: [mat], features: fs, ...(n === "lage" ? { komponentenLage: { K1: { dx: 100, dy: 50, dz: 0, achse: null, winkel: 0 } } } : {}) };
  await s.addInitScript(([d, m]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [m], programm: { kern: "occt" } })); }, [doc, mat]);
  await s.goto("http://localhost:" + (process.env.PORT || 8778) + "/index.html?test");
  await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); await s.waitForTimeout(600);
  erg[n] = await s.evaluate(() => ({ st: document.getElementById("status").textContent, k: window.sdcadTest.koerper().map((x) => [String(x.fid), Math.abs(x.volumen)]) })); await s.close();
}
ok(/Exakt aus dem CAD-Kern: 1 Körper/.test(erg.schale.st) && Math.abs(erg.schale.k[0][1] - (100 * 50 * 20 - 96 * 46 * 16)) < 5, `Schale ohne offene Seite: Hohlkörper ${erg.schale.k[0][1].toFixed(0)} mm³ (erwartet ${100 * 50 * 20 - 96 * 46 * 16})`);
ok(/Exakt aus dem CAD-Kern: 2 Körper/.test(erg.lage.st) && !/als Netz/.test(erg.lage.st), `Blechprofile an verschobener Komponente: exakt (${erg.lage.st})`);
ok(/Exakt aus dem CAD-Kern: 3 Körper/.test(erg.muster.st) && !/als Netz/.test(erg.muster.st), `Muster am Blechprofil: 3 exakte Körper (${erg.muster.st})`);
ok(/Exakt aus dem CAD-Kern: 2 Körper/.test(erg.spiegeln.st) && Math.abs(erg.spiegeln.k[0][1] - erg.spiegeln.k[1][1]) < 5, "Spiegeln am Blechprofil: Spiegelbild gleichen Volumens");
const vt = erg.teilen.k.reduce((a, [, v]) => a + v, 0);
ok(/Exakt aus dem CAD-Kern: 2 Körper/.test(erg.teilen.st) && Math.abs(vt - 290992) < 100, `Teilen am Blechprofil: beide Teile exakt, Summe ${vt.toFixed(0)} mm³ = Ganzes (${erg.teilen.st})`);
ok(/Exakt aus dem CAD-Kern: 3 Körper/.test(erg.flmuster.st) && !/als Netz/.test(erg.flmuster.st), `Muster am Flächenblech: 3 exakte Körper (${erg.flmuster.st})`);
const vF = erg.flteilen.k.reduce((a, [, v]) => a + v, 0);
ok(/Exakt aus dem CAD-Kern: 2 Körper/.test(erg.flteilen.st) && Math.abs(vF - 100 * 100 * 0.7) < 20, `Teilen am Flächenblech: beide Hälften exakt, Summe ${vF.toFixed(0)} mm³ = 100×100×0.7 (${erg.flteilen.st})`);
// Stirn-Quetschfalte: exakter Körper = Netz-Summe (Wand, Lasche, Falte), Genauigkeit «exakt»
const sq = (fw, ende, seite, schenkel, pts) => [{ id: "s1", typ: "skizze", name: "Skizze 1", ebene: "XY", elemente: [{ id: 1, art: "linie", pts, geschlossen: false }], bedingungen: [] },
  { id: "b1", typ: "blech", name: "Blechprofil 1", skizze: "s1", kette: 0, lage: "mitte", material: "z", laenge: 200, stueck: 1, richtung: "eine" },
  { id: "pk", typ: "profilkante", name: "Flansch Stirn", ziel: "b1", ende, schenkel, wert: { werkzeug: { typ: "flansch", winkel: fw, laenge: 25, radius: 1, bezug: "mitte", seite: 1 } } },
  { id: "sq", typ: "stirnquetsch", name: "Quetschfalte", ziel: "b1", ende, schenkel, seite, wand: "lasche" }];
const P90 = [[0, 0], [100, 0], [100, 60]], P120 = [[0, 0], [100, 0], [130, 52]];
const lauf = async (fs, kernAn) => { const s2 = await b.newPage({ viewport: { width: 1280, height: 800 } }); s2.on("pageerror", (e) => prob.push(e.message));
  await s2.addInitScript(([d, m, k]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [m], ...(k ? { programm: { kern: "occt" } } : {}) })); }, [{ objekt: "S", nr: "1", zaehler: 40, materialien: [mat], features: fs }, mat, kernAn]);
  await s2.goto("http://localhost:" + (process.env.PORT || 8778) + "/index.html?test");
  if (kernAn) await s2.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); else await s2.waitForTimeout(2000);
  await s2.waitForTimeout(500); const r = await s2.evaluate(() => ({ st: document.getElementById("status").textContent, v: window.sdcadTest.koerper().reduce((a, k) => a + Math.abs(k.volumen), 0), n: window.sdcadTest.koerper().length, g: ["sq", "pk", "b1"].map((i) => window.sdcadTest.genau(i)?.klasse), sn: window.sdcadTest.stirnNetze("b1") })); await s2.close(); return r; };
for (const [name, fs] of [["90°/S1", sq(90, "S1", "nach", 1, P90)], ["90°/S2 Seite vor", sq(90, "S2", "vor", 2, P90)], ["Biegung 120°", sq(90, "S1", "nach", 1, P120)]]) {
  const mesh = await lauf(fs, false), ex = await lauf(fs, true);
  ok(/Exakt aus dem CAD-Kern: 1 Körper/.test(ex.st) && ex.n === 1 && Math.abs(ex.v / mesh.v - 1) < 0.005, `Stirn-Quetschfalte ${name}: exakter Körper ${ex.v.toFixed(0)} mm³ = Netz-Summe ${mesh.v.toFixed(0)} (Δ ${((ex.v / mesh.v - 1) * 100).toFixed(2)} %)`);
  ok(ex.g.every((k) => k === "exact") && ex.sn === 0, `Stirn-Quetschfalte ${name}: Genauigkeit exakt (${ex.g.join("/")}), kein Netz mehr`);
}
ok(prob.length === 0, "keine Seitenfehler " + prob.join(" | "));
await b.close(); srv.close();
console.log(fehler ? `${fehler} Fehler` : "Exakt-Rest (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
