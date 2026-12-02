// App-Test Werkzeug «Massaufnahme» (App → CAD): Liste mit Status und Grundriss, Bauteile erzeugen (Lage nach Grundriss, Gehrung innen/aussen), Aktualisieren. Screenshots: SHOT=<ordner>
// node tests/app-kern/massimport.mjs (nach node build.mjs; Playwright/Chromium)
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";
const dist = resolve("dist"), { chromium } = createRequire(import.meta.url)("playwright");
const typ = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const srv = createServer((q, a) => { let p, d; try { p = q.url === "/" ? "index.html" : decodeURIComponent(q.url.slice(1).split("?")[0]); d = readFileSync(join(dist, p)); } catch { a.writeHead(404); a.end(); return; } a.writeHead(200, { "content-type": typ[extname(p)] ?? "application/octet-stream" }); a.end(d); }).listen(+process.env.PORT || 8775);
let fehler = 0; const ok = (b, t) => { console.log(`${b ? "✓" : "✗"} ${t}`); if (!b) fehler++; };
// Nachbau der Tabelle projects (id, name, order_no, customer, object, hinweis, status, archived, updated_at)
const db = { proj: [{ id: 7, name: "Dach Müller", order_no: "2026-114", customer: "Müller AG", object: "Haus 3, Bern", hinweis: null, status: "in_arbeit", archived: false, updated_at: "2026-11-20T10:00:00+00:00" }], n: 8, zeit: 1 };
const ref = JSON.parse(readFileSync("test/daten/app-freies-profil-111.json", "utf8"));
const MESS = [ref, { id: 112, project_id: 7, type: "freies_profil", title: "Defekt (1 Schenkel)", staerke_mm: "0.6", data: { schenkel: [{ laenge: 50, winkel: 0 }], segmente: [{ laenge: 1000 }] }, updated_at: "2026-11-02T08:00:00Z" },
  { id: 113, project_id: 7, type: "kamineinfassung", title: "Kamin Ost", staerke_mm: "0.7", data: { breiteVorne: 600 }, updated_at: "2026-11-03T08:00:00Z" }].map((z) => ({ ...z, project_id: 7 }));
const eb = JSON.parse(readFileSync("test/daten/app-einlaufblech-98.json", "utf8")); MESS.push({ ...eb, id: 114, project_id: 7 }); const kon = JSON.parse(readFileSync("test/daten/app-einlaufblech-konisch-99.json", "utf8")); MESS.push({ ...kon, id: 115, project_id: 7 }); const mau = JSON.parse(readFileSync("test/daten/app-mauerabdeckung-1.json", "utf8")); MESS.push({ ...mau, id: 116, project_id: 7 });
db.proj.push({ id: 9, name: "Alt Meier", order_no: "2025-007", customer: "Meier", object: "Scheune", hinweis: null, status: "abgeschlossen", archived: true, updated_at: "2025-01-01T10:00:00+00:00" });
const b = await chromium.launch(), s = await b.newPage({ viewport: { width: 1280, height: 800 } }), probleme = []; s.on("pageerror", (e) => probleme.push(e.message));
await s.route("**/nfgryuzkpwjfmdlmevuy.supabase.co/**", async (r) => {
  const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method(), body = q.postData() ? JSON.parse(q.postData()) : null, j = (st, d) => r.fulfill({ status: st, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(d) });
  if (m === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
  if (p === "/auth/v1/token") return body.password === "geheim" ? j(200, { access_token: "T", refresh_token: "R", expires_in: 3600, user: { id: "u1", email: body.email } }) : j(400, { error_description: "bad" });
  if (p === "/rest/v1/profiles") return j(200, [{ id: "u1", company_id: "f1", first_name: "Max", last_name: "Muster" }]);
  if (p === "/rest/v1/companies") return j(200, [{ name: "Muster AG" }]);
  if (p === "/rest/v1/rpc/has_permission") return j(200, true);
  if (p === "/rest/v1/cad_daten") return m === "GET" ? j(200, []) : j(201, [body]);
  if (p === "/rest/v1/measurements") return j(200, MESS);
  if (p === "/rest/v1/projects") {
    const id = u.searchParams.get("id");
    if (m === "GET") { let l = db.proj.map((x) => ({ ...x })); if (id) l = l.filter((x) => String(x.id) === id.slice(3)); else if (u.searchParams.get("archived")) l = l.filter((x) => !x.archived); return j(200, l); }
    if (m === "POST") { if (db.proj.some((x) => x.order_no.trim().toLowerCase() === body.order_no.trim().toLowerCase())) return j(409, { code: "23505", message: 'duplicate key value violates unique constraint "projects_firma_auftragsnr_eindeutig"' }); const z = { id: db.n++, hinweis: null, status: "offen", archived: false, updated_at: `2026-11-20T11:00:0${db.zeit++}+00:00`, ...body }; db.proj.push(z); return j(201, [z]); }
    if (m === "PATCH") { const z = db.proj.find((x) => String(x.id) === id.slice(3) && x.updated_at === decodeURIComponent(u.searchParams.get("updated_at")).slice(3)); if (!z) return j(200, []); Object.assign(z, body, { updated_at: `2026-11-20T12:00:0${db.zeit++}+00:00` }); return j(200, [z]); }
  }
  return j(404, {});
});
await s.addInitScript(() => { localStorage.setItem("sdcad-doc-0.2", JSON.stringify({ objekt: "Muster, Bern", nr: "2026-001", zaehler: 5, features: [] })); localStorage.setItem("sdcad-einstellungen", JSON.stringify({ materialien: [{ id: "zink07", name: "Titanzink 0.70", t: 0.7, ri: 1.0, k: 0.4, dichte: 7.2 }, { id: "zink06", name: "Titanzink 0.60", t: 0.6, ri: 1.0, k: 0.4, dichte: 7.2 }], programm: { kern: "occt" } })); });
await s.goto("http://localhost:" + (process.env.PORT || 8775) + "/index.html?test"); await s.waitForTimeout(800);
// ohne Anmeldung
await s.click("#aProjektWahl"); ok(/Anmeldung nötig/.test(await s.textContent("#pjInhalt")), "Ohne Anmeldung: Hinweis und Weg zum Konto");
await s.click('[data-pj-aktion="anmelden"]'); await s.waitForSelector("#cName", { timeout: 4000 });
await s.fill("#cName", "Max.Muster"); await s.fill("#cPass", "geheim"); await s.click('[data-cloud="anmelden"]');
await s.waitForFunction(() => /Abgleich fertig/.test(document.getElementById("eInhalt").textContent), null, { timeout: 8000 }); await s.click("#eAbbrechen");
const SHOT = process.env.SHOT, bild = async (n) => { if (SHOT) await s.screenshot({ path: `${SHOT}/${n}.png` }); };
const oeffne = async () => { await s.evaluate(() => document.getElementById("wMassaufnahme").click()); await s.waitForSelector("#maProjekt", { timeout: 4000 }); await s.selectOption("#maProjekt", "7"); await s.waitForSelector(".massliste li", { timeout: 4000 }); };
const profile = () => s.evaluate(() => window.sdcadTest.dok().features.filter((f) => f.typ === "profil"));
const ausdehnung = (id) => s.evaluate((i) => { const P = window.sdcadTest.meshPunkte(i).map((q) => (Array.isArray(q) ? q : [q.x, q.y, q.z])); return [0, 1, 2].map((k) => [Math.min(...P.map((q) => q[k])), Math.max(...P.map((q) => q[k]))]); }, id);
// Projektsuche und archivierte Projekte
await s.evaluate(() => document.getElementById("wMassaufnahme").click()); await s.waitForSelector("#maProjekt", { timeout: 4000 });
ok(await s.locator("#maProjekt option").count() === 2 && !/Meier/.test(await s.textContent("#maProjekt")), "Projektliste: archivierte Projekte sind zunächst nicht dabei");
await s.check("#maArchiv"); await s.waitForFunction(() => /Alt Meier/.test(document.getElementById("maProjekt")?.textContent || ""), null, { timeout: 4000 });
ok(/Alt Meier.*archiviert/.test(await s.textContent("#maProjekt")), "«auch archivierte Projekte» zeigt das archivierte Projekt, als archiviert markiert");
await s.fill("#maSuche", "meier"); await s.waitForTimeout(300);
ok(await s.locator("#maProjekt option").count() === 2 && /Alt Meier/.test(await s.textContent("#maProjekt")), "Suche «meier» filtert auf das passende Projekt");
await s.fill("#maSuche", "2026-114"); await s.waitForTimeout(300);
ok(/Dach Müller/.test(await s.textContent("#maProjekt")) && !/Alt Meier/.test(await s.textContent("#maProjekt")), "Suche nach Auftrags-Nr. findet «Dach Müller»");
await s.fill("#maSuche", ""); await s.uncheck("#maArchiv"); await s.waitForTimeout(500);
await oeffne();
const liste = await s.textContent(".massliste");
ok(/fehlerhaft/.test(liste) && /noch kein Generator/.test(liste) && /Referenz/.test(liste), "Werkzeug Massaufnahme: Liste mit bereit/Warnung, fehlerhaft und «noch kein Generator»");
console.log("grundriss", await s.locator("svg.grundriss").count());
ok(await s.locator("svg.grundriss").count() >= 2, "Grundriss der Einlaufblech-Aufnahme wird gezeigt");
ok(await s.locator('[data-ma="erzeugen"]').count() === 4 && await s.locator('[data-ma="merken"]').count() === 1, "Knöpfe: «Bauteile erzeugen» nur bei Generator");
await bild("1-massaufnahme");
// Freies Profil erzeugen: Richtung wie in der App (Winkel gespiegelt, Startwinkel)
await s.locator('[data-ma="erzeugen"][data-mid="111"]').click(); await s.waitForTimeout(1500);
let pf = (await profile()).filter((f) => f.herkunft?.messaufnahmeId === 111);
ok(pf.length === 2 && pf.every((f) => f.start === -90 && f.zeilen[0].winkel === 180) && pf.some((f) => f.laenge === 490), "Freies Profil: Startwinkel −90° und Winkel gespiegelt wie in der App-Zeichnung");
// Einlaufblech: 7 Bauteile nach Grundriss
await oeffne(); await s.locator('[data-ma="erzeugen"][data-mid="114"]').click(); await s.waitForTimeout(2500);
const ef = (await profile()).filter((f) => f.herkunft?.messaufnahmeId === 114);
ok(ef.length === 7 && ef.every((f) => f.ebeneFrei && f.ebene === "frei:" + f.id && f.komponente), "Einlaufblech: 7 Bauteile mit freier Lage nach Grundriss, als Komponente gruppiert");
const g4 = ef[3], g5 = ef[4];
ok(g4.gehrung?.start?.innen === false && g5.gehrung?.ende?.innen === false && ef[0].herkunft.dachseite === "links", "Dachseite links (Standard): +90° im Grundriss = Aussenecke");
await s.waitForTimeout(2500);
const x = await ausdehnung(g4.id), y = await ausdehnung(ef[0].id);
const spanne = (a) => a.map(([lo, hi]) => hi - lo);
ok(Math.abs(Math.max(...spanne(y)) - 2070) < 1.5, `Gerades Stück: Länge ${Math.max(...spanne(y)).toFixed(1)} = 2070`);
ok(Math.max(...spanne(x)) > 2170 + 80 && Math.max(...spanne(x)) < 2170 + 130, `Gehrungsstück: ${Math.max(...spanne(x)).toFixed(0)} mm (${JSON.stringify(x.map((q) => q.map((v) => Math.round(v))))}), Aussenecke = länger als die Ecklinie (2170 mm)`);
ok(Math.abs(ef[1].ebeneFrei.o[0] - 4070) < 1e-6 && ef[0].steck?.seite === "ende" && ef[0].steck.laenge === 70, "Stoss überlappt: Stück 2 beginnt bei 2000, endet bei 4070; Stück 1 hat ein 70-mm-Steckende");
// Stück 1 liegt in +x: Ausdehnung in x ≈ 2070, in z (Dachseite rechts = +z) ≈ Schenkelbreite
ok(y[2][0] < -80 && y[2][1] < 5, "Dachseite links: Restschenkel liegt links der Laufrichtung (−z)");
// Endzugaben als Umschläge an beiden Blechflächen (Stirn S2 am ersten, S1 am letzten Stück)
const ek = await s.evaluate(() => window.sdcadTest.dok().features.filter((f) => f.typ === "profilkante" && f.endzugabe));
ok(ek.length === 4 && ek.filter((x) => x.ende === "S2" && x.ziel === ef[0].id).length === 2 && ek.filter((x) => x.ende === "S1" && x.ziel === ef[6].id).length === 2, "Endzugaben: je 2 Umschläge (Mass-A-Schenkel und Restschenkel) am Anfang des ersten und am Ende des letzten Stücks");
const e0 = ek.filter((x) => x.ziel === ef[0].id).sort((a, b) => a.schenkel - b.schenkel);
ok(e0[0].schenkel === 2 && e0[1].schenkel === 3 && e0[0].wert.werkzeug.seite === -e0[1].wert.werkzeug.seite && e0[0].wert.werkzeug.laenge === 10, "Mass-A-Schenkel (2) und Restschenkel (3): Umschläge zu entgegengesetzten Seiten, 10 mm");
const st0 = await s.evaluate((id) => window.sdcadTest.stirn(id), ef[0].id), dxf0 = await s.evaluate((id) => window.sdcadTest.dxf(id), ef[0].id);
ok(st0.length === 2 && st0.every((l) => l.ende === "S2" && l.laenge > 10 && l.laenge < 14) && !(await s.evaluate((id) => window.sdcadTest.stirnFehler(id), ef[0].id)), `Abwicklung: 2 Laschen (je ≈ ${st0[0]?.laenge?.toFixed(1)} mm Zuschnitt) ohne Fehler; zwischen den Laschen bleibt die Biegezone ausgeklinkt (${st0.map((l) => l.s0.toFixed(0) + "–" + l.s1.toFixed(0)).join(" | ")})`);
ok(/Stirnflansch 2 Laschen/.test(dxf0) && (dxf0.match(/\nZUSCHNITT\n/g) || []).length > 8, "DXF: Zuschnitt-Umriss mit den Laschen und Ausklinkungen");
ok(st0[0].s1 < st0[1].s0, "Laschen überlappen sich in der Abwicklung nicht (Ausschnitt an der Biegung B2)");
// Stirnlaschen (Endumschläge) sind exakte Körper: Netz entfällt, Genauigkeit «exakt», Volumen enthält die Laschen
await s.waitForFunction(() => /Exakt aus dem CAD-Kern/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); await s.waitForTimeout(1500);
ok(await s.evaluate((id) => window.sdcadTest.stirnNetze(id), ef[0].id) === 0 && await s.evaluate((id) => window.sdcadTest.stirnNetze(id), ef[6].id) === 0, "Endumschläge: keine Netz-Laschen mehr (alles im exakten Körper)");
const gk = await Promise.all(ek.map((x) => s.evaluate((id) => window.sdcadTest.genau(id), x.id))), gp = await s.evaluate((id) => window.sdcadTest.genau(id), ef[0].id);
ok(gk.every((g) => g?.klasse === "exact") && gp?.klasse === "exact", `Genauigkeit: Endumschläge «${gk[0]?.klasse}», Bauteil «${gp?.klasse}» (${gp?.grund})`);
const vk = await s.evaluate(() => window.sdcadTest.koerper().map((x) => [String(x.fid), Math.abs(x.volumen)])), v0 = vk.find(([f]) => f === ef[0].id)?.[1], v1 = vk.find(([f]) => f === ef[1].id)?.[1];
ok(v0 > v1 + 800 && v0 < v1 + 2200, `Volumen Stück 1 (mit Endumschlägen) ${v0?.toFixed(0)} mm³ gegenüber Stück 2 (ohne) ${v1?.toFixed(0)}: Laschen ≈ ${(v0 - v1)?.toFixed(0)} mm³ (erwartet ≈ 1400)`);
// Einlaufblech konisch aus derselben Liste
await oeffne(); await s.locator('[data-ma="erzeugen"][data-mid="115"]').click(); await s.waitForTimeout(2000);
const kf = (await profile()).filter((f) => f.herkunft?.messaufnahmeId === 115);
ok(kf.length === 4 && kf.every((f) => f.herkunft.art === "einlaufblech_konisch" && f.ebeneFrei) && kf[0].steck?.endZeilen && kf[0].zeilen[1].L === 60 && kf[0].steck.endZeilen[1].L === 48, "Einlaufblech konisch: 4 Bauteile, Mass A 60 → 48 (eng) im Querschnitt hinterlegt");
// Konisch: Endumschläge am Anfang des ersten (breiter Querschnitt) und am Ende des letzten Stücks (anderer Querschnitt) – alles exakt
await s.waitForFunction(() => /Exakt aus dem CAD-Kern/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); await s.waitForTimeout(1500);
const ke = await s.evaluate(() => window.sdcadTest.dok().features.filter((f) => f.typ === "profilkante" && f.endzugabe)), kk = ke.filter((x) => kf.some((f) => f.id === x.ziel));
ok(kk.length === 4 && await s.evaluate((a) => a.every((id) => window.sdcadTest.stirnNetze(id) === 0), [kf[0].id, kf[3].id]) && (await Promise.all([kf[0].id, kf[3].id].map((id) => s.evaluate((i) => window.sdcadTest.genau(i), id)))).every((g) => g?.klasse === "exact"), "Konisch: 4 Endumschläge, am engen/anderen Ende des letzten Stücks ebenfalls exakt (kein Netz)");
const stx = await s.textContent("#status"); ok(!/als Netz/.test(stx), "Statuszeile: nichts «als Netz» (" + stx.slice(0, 90) + ")");
// Dialog: Gehrung Ende umschalten
await s.evaluate((id) => window.sdcadTest.bearbeite(id), g4.id); await s.waitForSelector("#d_gehrEnde", { timeout: 4000 }).catch(() => {});
await s.evaluate(() => document.getElementById("dAbbrechen")?.click());
// Aktualisieren: App-Stand ändert sich (Mass A 50 → 60, Rest 126 → 116)
MESS[3] = { ...MESS[3], data: { ...MESS[3].data, massA: 60, restBreite: 116 } };
await oeffne(); await s.locator('[data-ma="aktualisieren"][data-mid="114"]').click(); await s.waitForTimeout(2500);
const ef2 = (await profile()).filter((f) => f.herkunft?.messaufnahmeId === 114);
ok(ef2.length === 7 && ef2.every((f) => f.zeilen[1].L === 60 && f.zeilen[2].L === 116), "Im Modell aktualisieren: alle 7 Bauteile mit Mass A 60 / Rest 116");
ok(/7 Bauteil\(e\) aktualisiert/.test(await s.textContent("#maMeldung")), "Meldung: 7 aktualisiert");
await bild("2-aktualisiert");
// Werkstattblätter: gleiche Stücke auf einem Blatt, Montageübersicht mit Grundriss
const bl = await s.evaluate(() => window.sdcadTest.blaetter(false));
const nBlatt = (bl.match(/<section class="blatt"/g) || []).length, nUeb = (bl.match(/blatt uebersicht/g) || []).length;
ok(nUeb === 2 && /Montageübersicht/.test(bl) && /class="pos"/.test(bl), "Druck: je Einlaufblech-Aufnahme eine Montageübersicht mit Grundriss, Positionen als Marken");
ok(nBlatt >= 3 && nBlatt < 20, `Druck: gleiche Stücke zusammengefasst (${nBlatt} Blätter für 7 + 4 Einlaufbleche, 2 Profile, 1 Traufblech)`);
await s.click("#maZu"); await s.waitForTimeout(500); await s.click("text=Iso"); await s.waitForTimeout(400); await s.click("text=Alles"); await s.waitForTimeout(1200); await bild("3-modell");
if (SHOT) { await s.evaluate(() => window.sdcadTest.setzeKamera([9300, 900, 1100], [8380, 0, 150])); await s.waitForTimeout(700); await bild("4-ecke-innen"); await s.evaluate(() => window.sdcadTest.setzeKamera([7600, 900, -900], [8380, 0, 150])); await s.waitForTimeout(700); await bild("5-ecke-aussen-seite"); }
if (SHOT) {
  await s.evaluate(() => window.sdcadTest.setzeKamera([-230, 120, -230], [0, -30, -40])); await s.waitForTimeout(800); await bild("8-endumschlag-3d");
  const hb = await s.evaluate((id) => window.sdcadTest.blatt(id), ef[0].id); await s.evaluate((h) => { document.getElementById("druck").innerHTML = h; }, hb); await s.emulateMedia({ media: "print" }); await s.setViewportSize({ width: 794, height: 1500 }); await s.waitForTimeout(500); await s.screenshot({ path: SHOT + "/7-blatt-endumschlag.png", fullPage: true }); await s.emulateMedia({ media: "screen" }); await s.setViewportSize({ width: 1280, height: 800 }); await s.evaluate(() => { document.getElementById("druck").innerHTML = ""; });
}
if (SHOT) { await s.evaluate((h) => { document.getElementById("druck").innerHTML = h; }, bl); await s.emulateMedia({ media: "print" }); await s.setViewportSize({ width: 794, height: 1123 }); await s.waitForTimeout(500); await s.screenshot({ path: SHOT + "/6-blaetter.png", fullPage: true }); await s.emulateMedia({ media: "screen" }); await s.setViewportSize({ width: 1280, height: 800 }); await s.evaluate(() => { document.getElementById("druck").innerHTML = ""; }); }
// Mauerabdeckung: 4 Stücke, Gehrungen an den Ecken, alles exakt
await s.click("#maZu").catch(() => {}); await oeffne(); await s.locator('[data-ma="erzeugen"][data-mid="116"]').click(); await s.waitForTimeout(2500);
const mf = (await profile()).filter((f) => f.herkunft?.messaufnahmeId === 116);
console.log("mf", mf.length, JSON.stringify(mf.map((f) => [f.herkunft?.art, f.ebeneFrei ? 1 : 0, f.zeilen?.length, f.gehrung ? 1 : 0])));
ok(mf.length === 4 && mf.every((f) => f.herkunft.art === "mauerabdeckung" && f.ebeneFrei && f.zeilen.length === 7) && mf.filter((f) => f.gehrung).length === 2, "Mauerabdeckung: 4 Bauteile, 7 Schenkel, 2 mit Gehrung");
await s.waitForFunction(() => /Exakt aus dem CAD-Kern/.test(document.getElementById("status").textContent), null, { timeout: 90000 }).catch(() => {}); await s.waitForTimeout(1500);
const mg = await Promise.all(mf.map((f) => s.evaluate((i) => window.sdcadTest.genau(i), f.id)));
ok(mg.every((g) => g?.klasse === "exact"), "Mauerabdeckung: alle Bauteile exakt (" + mg.map((g) => g?.klasse).join(",") + ")");
ok(!probleme.length, "Keine Skriptfehler " + probleme.join("|"));
await b.close(); srv.close(); console.log(fehler ? `${fehler} Fehler` : "Massimport: alle Tests bestanden"); process.exit(fehler ? 1 : 0);
