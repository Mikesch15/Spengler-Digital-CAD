// App-Test Endzugaben am Einlaufblech: die Umschläge des Profils (Schenkel 1 und 4) bekommen ebenfalls die Endzugabe, so entsteht an den Ecken eine Gehrung statt einer Ausklinkung
// node tests/app-kern/endzugabe.mjs (nach node build.mjs)
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { createRequire } from "node:module"; import { extname, join, resolve } from "node:path";
import { ausAppZeile } from "../../kern/austausch.js"; import { erzeuge } from "../../kern/generator/index.js";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] || "application/octet-stream" }); a.end(d); }).listen(process.env.PORT || 8777);
const roh = JSON.parse(readFileSync(process.env.FIX || "test/daten/app-einlaufblech-98.json")), mat = { id: "z", name: "Z", t: 0.6, ri: 1, k: 0.4, dichte: 7.2 };
let fehler = 0; const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fehler++; };
const r = erzeuge(ausAppZeile(roh), { dachseite: "links" }), T = r.teile, t = T[0];
const doc = { objekt: "K", nr: "1", zaehler: 30, materialien: [mat], features: [{ id: "p0", typ: "profil", name: t.name, start: t.start, zeilen: t.zeilen, material: "z", laenge: t.laenge, stueck: 1, richtung: "eine", ebene: "frei:p0", ebeneFrei: t.ebeneFrei, frei: t.frei }] };
const b = await chromium.launch(), s = await b.newPage({ viewport: { width: 1280, height: 800 } }); s.on("pageerror", (e) => console.log("PAGEERR", e.message));
await s.addInitScript(([d, m]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [m], programm: { kern: "occt" } })); }, [doc, mat]);
await s.goto("http://localhost:" + (process.env.PORT || 8777) + "/index.html?test"); await s.waitForTimeout(2500);
const lauf = async (sp) => { await s.evaluate(() => { document.getElementById("status").textContent = ""; }); await s.evaluate((sp2) => window.sdcadTest.setzeEndumschlag("p0", sp2), sp); await s.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); await s.waitForTimeout(1200);
  const dx = await s.evaluate(() => window.sdcadTest.dxf("p0")), st = await s.textContent("#status"), n = await s.evaluate(() => window.sdcadTest.dok().features.filter((f) => f.typ === "profilkante" && f.endzugabe).length), g = await s.evaluate(() => window.sdcadTest.genau("p0")?.klasse);
  const tz = dx.split("\n").map((x) => x.trim()); const L = []; for (let i = 0; i < tz.length - 1; i++) if (tz[i] === "0" && tz[i + 1] === "LINE") { const d = {}; let j = i + 2; while (j < tz.length - 1 && tz[j] !== "0") { d[tz[j]] = tz[j + 1]; j += 2; } if (d["8"] === "ZUSCHNITT") L.push([+d["10"], +d["20"], +d["11"], +d["21"]]); }
  const ymin = Math.min(...L.flatMap((l) => [l[1], l[3]])), breite = Math.max(...L.flatMap((l) => [l[0], l[2]])), oben = L.filter((l) => Math.abs(l[1] - ymin) < 1e-6 && Math.abs(l[3] - ymin) < 1e-6), abdeckung = oben.reduce((a, l) => a + Math.abs(l[2] - l[0]), 0);
  const diag = L.filter((l) => Math.abs(l[0] - l[2]) > 0.5 && Math.abs(l[1] - l[3]) > 0.5);
  return { st, n, g, abdeckung, breite, diag: diag.length, diagOk: diag.every((l) => { const w = Math.atan2(Math.abs(l[1] - l[3]), Math.abs(l[0] - l[2])) * 180 / Math.PI; return w > 30 && w < 50; }) }; };
{ const r0 = await lauf({ achse: 1, anfang: 10, ende: 10 }), r1 = await lauf({ achse: 1, anfang: 10, ende: 10, mitUmschlaegen: true });
  ok(r0.n === 4, `Standard: nur die beiden Blechflächen bekommen Endumschläge (kein Umschlag am Umschlag): ${r0.n} Umschläge`);
  ok(/Exakt aus dem CAD-Kern: 1 Körper/.test(r0.st) && r0.g === "exact", `exakter, gültiger Körper (${r0.st.slice(0, 60)}), Genauigkeit «${r0.g}»`);
  ok(r0.diag >= 4 && r0.diagOk, `Gehrung: ${r0.diag} schräge Kanten im Zuschnitt (Endzugabe und Kerbe im Umschlag), gerade von Ecke zu Ecke (30°–50°)`);
  ok(r1.n === 8, `Auf Wunsch (mitUmschlaegen) auch Laschen an den Umschlägen: ${r1.n} Umschläge`); }
{ // Älteres Modell (Endzugabe zeitweise auch an den Umschlag-Schenkeln 1 und 4 = «Umschlag am Umschlag»): diese Laschen entfallen beim Öffnen
  const alt = JSON.parse(readFileSync("test/daten/app-endzugabe-alt.json", "utf8")), s3 = await b.newPage({ viewport: { width: 1280, height: 800 } }); s3.on("pageerror", (e) => console.log("PAGEERR", e.message));
  await s3.addInitScript(([d, m]) => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify(d)); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: m, programm: { kern: "occt" } })); }, [alt, alt.materialien]);
  await s3.goto("http://localhost:" + (process.env.PORT || 8777) + "/index.html?test"); await s3.waitForFunction(() => /Exakt aus dem CAD-Kern|CAD-Kern:/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); await s3.waitForTimeout(1500);
  const sch = await s3.evaluate(() => window.sdcadTest.dok().features.filter((f) => f.typ === "profilkante" && f.endzugabe).map((f) => f.schenkel).sort().join(","));
  ok(sch === "2,3", `Älteres Modell: Endumschläge an den Umschlag-Schenkeln entfallen beim Öffnen (übrig: Schenkel ${sch})`);
  ok(await s3.evaluate(() => window.sdcadTest.stirnNetze("f8")) === 0, "Älteres Modell: Laschen exakt (kein Netz)"); await s3.close(); }
await s.close?.(); await b.close(); srv.close(); console.log(fehler ? `${fehler} Fehler` : "Endzugaben mit Gehrung (App): alle Prüfungen bestanden"); process.exit(fehler ? 1 : 0);
