// Tests Generator «Einlaufblech gerade» (Referenz: echte Aufnahme der App, ID 98 gekürzt)
import { readFileSync } from "node:fs";
import { ausAppZeile, pruefe } from "../kern/austausch.js";
import { erzeuge, abweichungen, aktualisiereAusMessung } from "../kern/generator/index.js";
import { freiesProfil } from "../kern/profile.js";
import { berechne } from "../kern/geometrie.js";
let fehler = 0; const ok = (b, t) => { console.log(`${b ? "✓" : "✗"} ${t}`); if (!b) fehler++; };
const z = JSON.parse(readFileSync(new URL("./daten/app-einlaufblech-98.json", import.meta.url)));
const u = ausAppZeile(z, { id: 53 });
const p = pruefe(u);
ok(p.ok && p.cad.mass_a_mm === 50 && p.cad.rest_mm === 126 && p.cad.umschlag_mm === 12, "Referenz gültig, Umschlag je 12 mm aus Abwicklung − A − Rest (200−50−126)");
ok(p.warnungen.some((w) => /nicht gespeichert/.test(w)), "Warnung: Umschlag angenommen");
const r = erzeuge(u, { dachseite: "rechts" }), rl = erzeuge(u);
ok(r.ok && r.teile.length === 7 && r.plan.length === 7, "7 Stücke = 7 Bauteile, gelegt nach dem Grundriss");
const g = r.teile[0];
ok(g.stueck === 1 && g.staerke === 0.7 && g.zeilen.length === 4 && g.start === -90 && g.gehrung === null, "Stück 1: 0.7 mm, 4 Schenkel, A zeigt nach unten (Start −90°), keine Gehrung");
ok(g.zeilen[0].art === "umschlag" && g.zeilen[2].art === "umschlag" && g.zeilen[1].winkel === -60 && g.zeilen[1].L === 50 && g.zeilen[2].L === 126, "Profil: Umschlag · A 50 · Biegung 180°−120° · Rest 126 · Umschlag");
// Gehrung: Stück 4 (Index 3) rechts, Winkel +90 → Rechtsknick = Innenecke; Stück 5 links
const s4 = r.teile[3], s5 = r.teile[4];
ok(s4.gehrung && s4.gehrung.start?.innen === true && !s4.gehrung.ende && s4.gehrung.winkel === 45, "Stück 4: Gehrung am Ende (Laufrichtung), Innenecke aus +90° im Grundriss");
ok(s5.gehrung && s5.gehrung.ende?.innen === true && !s5.gehrung.start, "Stück 5: Gehrung am Anfang, gleiche Innenecke");
ok(/Innenecke/.test(s4.notiz) && /Innenecke/.test(s5.notiz), "Notiz nennt die Eckenart");
// Lage: Stück 1 läuft in +x, Ebene am Stückende, rechts = +z
const e0 = g.ebeneFrei;
ok(Math.abs(e0.o[0] - 2070) < 1e-9 && Math.abs(e0.u[2] - 1) < 1e-9 && e0.v[1] === 1, "Ebene Stück 1: Ursprung am Stückende (2070, 0, 0), u = rechts (+z), v = oben");
ok(r.teile.every((t) => t.herkunft.messaufnahmeId === 98 && /^#\d+$/.test(t.herkunft.schluessel)), "Herkunft je Stück mit Schlüssel #Index");
// CAD-Zuschnitt darf die gewählte Abwicklung (Streifenbreite 200) nicht überschreiten
const m = { t: 0.7, ri: 1, k: 0.4 }, { start, ops } = freiesProfil(g.start, g.zeilen, m), res = berechne(start, ops, m.t, m.ri, m.k);
ok(Math.abs(res.zuschnitt - 200) < 2, `CAD-Zuschnitt ${res.zuschnitt.toFixed(2)} mm weicht von der App-Abwicklung 200 mm um < 2 mm ab (CAD rechnet Biegezugaben, App summiert Schenkel)`);
const k = (fn) => { const c = JSON.parse(JSON.stringify(z)); fn(c); return pruefe(ausAppZeile(c)); };
ok(!k((c) => (c.data.winkel = 180)).ok && !k((c) => (c.data.winkel = 0)).ok, "Winkel 0°/180° → Fehler");
ok(!k((c) => (c.data.massA = 0)).ok, "Mass A fehlt → Fehler");
ok(!k((c) => (c.data.restBreite = 190)).ok, "A + Rest > Abwicklung → Fehler");
ok(!k((c) => (c.data.pieces = [])).ok, "Keine Stücke → Fehler");
ok(!k((c) => (c.staerke_mm = null)).ok, "Blechstärke fehlt → Fehler");
ok(!k((c) => (c.data.pieces[0].laenge = -1)).ok, "Negative Stücklänge → Fehler");
ok(abweichungen(g).length === 0, "Unverändert: keine Abweichung");
const c2 = JSON.parse(JSON.stringify(z)); c2.data.massA = 60; c2.data.restBreite = 116;
const a = aktualisiereAusMessung(r.teile[2], ausAppZeile(c2));
ok(a.ok && a.geaendert && a.neu.zeilen[1].L === 60 && a.neu.ebeneFrei, "Aktualisieren: Mass A 60 übernommen, Stück über Schlüssel gefunden, Lage mitgeliefert");
c2.data.pieces = c2.data.pieces.slice(0, 2);
ok(!aktualisiereAusMessung(r.teile[5], ausAppZeile(c2)).ok, "Aktualisieren: Stück 6 existiert nicht mehr → Fehler, nichts geändert");
// Dachseite links (Standard): Querschnitt gespiegelt, Knick +90° ist dann eine Aussenecke
ok(rl.teile[0].zeilen[0].winkel === 180 && rl.teile[0].zeilen[1].winkel === 60 && rl.teile[0].zeilen[2].winkel === -180, "Dachseite links: alle Drehrichtungen gespiegelt");
ok(rl.teile[3].gehrung.start.innen === false && rl.teile[4].gehrung.ende.innen === false && r.teile[3].gehrung.start.innen === true, "Dachseite links: +90° = Aussenecke, rechts: Innenecke");
ok(rl.teile[0].herkunft.dachseite === "links" && r.teile[0].herkunft.dachseite === "rechts", "Herkunft merkt sich die Dachseite");
const ak = aktualisiereAusMessung(rl.teile[2], u);
ok(ak.ok && !ak.geaendert, "Aktualisieren mit gleicher Dachseite: keine Änderung");
console.log(fehler ? `${fehler} Fehler` : "Einlaufblech: alle Tests bestanden"); process.exit(fehler ? 1 : 0);
