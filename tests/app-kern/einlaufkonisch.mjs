// App-Test Einlaufblech konisch (Massaufnahme 99): Mass A verläuft über die Stücklänge (ruled Loft im exakten Kern), Stösse stecken ineinander,
// Gehrungsecke mit Lasche. node tests/app-kern/einlaufkonisch.mjs (nach node build.mjs)
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { extname, join, resolve } from "node:path";
import { ausAppZeile } from "../../kern/austausch.js"; import { erzeuge } from "../../kern/generator/index.js";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] || "application/octet-stream" }); a.end(d); }).listen(process.env.PORT || 8777);
let fehler = 0; const ok = (c, t) => { console.log(`${c ? "✓" : "✗"} ${t}`); if (!c) fehler++; };
const roh = JSON.parse(readFileSync("test/daten/app-einlaufblech-konisch-99.json")), mat = { id: "z", name: "Z", t: 0.6, ri: 1, k: 0.4, dichte: 7.2 };
const r = erzeuge(ausAppZeile(roh), { dachseite: "rechts" }), T = r.teile;
const doc = { objekt: "K", nr: "1", zaehler: 30, materialien: [mat], features: T.map((t, i) => ({ id: "p" + i, typ: "profil", name: t.name, start: t.start, zeilen: t.zeilen, material: "z", laenge: t.laenge, stueck: 1, richtung: "eine", ebene: "frei:p" + i, ebeneFrei: t.ebeneFrei, frei: t.frei, ...(t.gehrung ? { gehrung: t.gehrung } : {}), ...(t.steck ? { steck: t.steck } : {}) })) };
const b = await chromium.launch(), pr = [], s = await b.newPage({ viewport: { width: 1280, height: 800 } }); s.on("pageerror", (e) => pr.push(e.message));
await s.addInitScript(([d, m]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [m], programm: { kern: "occt" } })); }, [doc, mat]);
await s.goto("http://localhost:" + (process.env.PORT || 8777) + "/index.html?test");
await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }); await s.waitForTimeout(800);
const st = await s.textContent("#status"), k = await s.evaluate(() => window.sdcadTest.koerper().map((x) => [String(x.fid), Math.abs(x.volumen)]));
ok(/Exakt aus dem CAD-Kern: 4 Körper/.test(st), `4 exakte, gültige Körper (${st})`);
const ueber = /(\d+) Überschneidung/.exec(st)?.[1] ?? 0;
ok(+ueber <= 1, `Keine echten Überschneidungen (höchstens die Berührung der Lasche): ${ueber}`);
const vol = (id) => k.find(([f]) => f === id)?.[1] ?? 0, breite = (i) => 0.6 * 250.3 * T[i].laenge;
ok([0, 1, 2, 3].every((i) => Math.abs(vol("p" + i) / breite(i) - 1) < 0.05), `Volumen je Stück ≈ Blechdicke × Abwicklung × Länge (${[0, 1, 2, 3].map((i) => (vol("p" + i) / breite(i)).toFixed(3)).join(" / ")})`);
// Mass A verläuft: tiefster Punkt (A-Schenkel nach unten) am Stückanfang gegenüber dem Stückende
const tief = (id, xlo, xhi) => s.evaluate(([i, a, b2]) => { const P = window.sdcadTest.meshPunkte(i).map((q) => (Array.isArray(q) ? q : [q.x, q.y, q.z])).filter((q) => q[0] >= a && q[0] <= b2); return Math.min(...P.map((q) => q[1])); }, [id, xlo, xhi]);
const t0a = await tief("p0", 0, 60), t0e = await tief("p0", 2010, 2070);
ok(t0a < t0e - 8 && t0a < -55 && t0e > -52, `Stück 1: A-Schenkel am Anfang ${(-t0a).toFixed(1)} mm lang, am Ende ${(-t0e).toFixed(1)} mm (Mass A 60 → 48 am engen Ende)`);
ok(pr.length === 0, "keine Seitenfehler " + pr.join(" | "));
await b.close(); srv.close();
console.log(fehler ? `${fehler} Fehler` : "Einlaufblech konisch (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
