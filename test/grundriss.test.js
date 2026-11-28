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
console.log(fehler ? `${fehler} Fehler` : "Grundriss: alle Tests bestanden"); process.exit(fehler ? 1 : 0);
