import { grundriss, ebeneStueck } from "../kern/grundriss.js";
let fehler = 0; const ok = (b, t) => { console.log(`${b ? "✓" : "✗"} ${t}`); if (!b) fehler++; };
const f = (laenge, winkel = 0, gl = false, gr = false) => ({ laenge, winkel, gehrungLinks: gl, gehrungRechts: gr });
// Rechteck gegen den Uhrzeigersinn (Linksknicke −90): Aussenecken
const g = grundriss([f(100, -90, false, true), f(50, -90, true, true), f(100, -90, true, true), f(50, 0, true, false)]);
ok(Math.abs(g[1].start[0] - 100) < 1e-9 && Math.abs(g[1].start[1]) < 1e-9, "Stück 2 beginnt am Ende von Stück 1");
ok(Math.abs(g[1].ende[1] + 50) < 1e-9 && Math.abs(g[1].ende[0] - 100) < 1e-9, "Linksknick −90° läuft in Bildschirm-y nach oben");
ok(Math.abs(g[3].ende[0]) < 1e-9 && Math.abs(g[3].ende[1]) < 1e-9, "Rechteck schliesst");
ok(g[0].eckeEnde.typ === "aussen" && g[1].eckeStart.typ === "aussen" && g[1].eckeEnde.typ === "aussen" && g[3].eckeEnde === null, "Linksknicke = Aussenecken, auch am Folgestück");
const h = grundriss([f(100, 90, false, true), f(100, 0, true, false)]);
ok(h[0].eckeEnde.typ === "innen" && h[1].eckeStart.typ === "innen" && h[0].eckeEnde.halb === 45, "Rechtsknick +90° = Innenecke, Gehrung 45°");
ok(grundriss([f(100, 90, false, false), f(10)])[0].eckeEnde === null, "Knick ohne Gehrung: keine Gehrungsecke");
const e = ebeneStueck(g[0]);
ok(Math.abs(e.u[0]) < 1e-9 && Math.abs(e.u[2] - 1) < 1e-9, "Laufrichtung +x: rechte Seite = +z (Bildschirm unten)");
// beliebige Gehrungswinkel: Knick 135° (stumpfer Weg, Gehrung 67.5°), 60° (45° → 30°), −30°
const w3 = grundriss([f(100, 135, false, true), f(100, 0, true, false)]);
ok(w3[0].eckeEnde.halb === 67.5 && w3[0].eckeEnde.winkel === 135 && w3[0].eckeEnde.typ === "innen", "Knick 135° → Gehrungswinkel 67.5°");
const w4 = grundriss([f(100, -60, false, true), f(100, 0, true, false)]);
ok(w4[0].eckeEnde.halb === 30 && w4[0].eckeEnde.typ === "aussen", "Knick −60° → Gehrungswinkel 30°, Aussenecke");
const rd = (rad) => Math.round(rad * 1e6) / 1e6;
ok(rd(w4[1].start[0]) === 100 && rd(w4[1].ende[0]) === rd(100 + 100 * Math.cos(-Math.PI / 3)) && rd(w4[1].ende[1]) === rd(100 * Math.sin(-Math.PI / 3)), "Folgestück läuft im Knickwinkel weiter");
// Überlappung der Stösse: Folgestück beginnt nach Stoss/Stoss-Länge, Ecken bleiben an der Ecklinie
const ov = grundriss([{ laenge: 2070, stossStoss: 2000, winkel: 0 }, { laenge: 2170, stossStoss: 2000, winkel: 90, gehrungRechts: true }, { laenge: 1000, stossStoss: 1000, winkel: 0, gehrungLinks: true }], [0, 0], { stoss: true });
ok(ov[0].ueberlappung === 70 && Math.abs(ov[1].start[0] - 2000) < 1e-9, "Stoss: Stück 2 beginnt bei 2000 (nicht 2070), Überlappung 70 mm");
ok(ov[1].ueberlappung === 0 && Math.abs(ov[2].start[0] - 4170) < 1e-9, "Gehrungsecke: Folgestück beginnt an der Ecklinie (2000 + 2170)");
ok(Math.abs(ov[0].ende[0] - 2070) < 1e-9, "Stückende bleibt die physische Länge (2070)");
console.log(fehler ? `${fehler} Fehler` : "Grundriss: alle Tests bestanden"); process.exit(fehler ? 1 : 0);
