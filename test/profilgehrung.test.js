import { berechne } from "../kern/geometrie.js";
import { freiesProfil } from "../kern/profile.js";
import { blechQuerschnitt, verschiebeProfil } from "../kern/cad/blech.js";
import { profilPolygon } from "../kern/cad/skizzeProfile.js";
import { polygoneUeberlappen, ecklinie, steckVersatz, gehrungAchse, vorzeichen, zVerschiebung, halbraumLokal, gehrungHalbraeume } from "../kern/profilGehrung.js";
let fehler = 0; const ok = (b, t) => { console.log(`${b ? "✓" : "✗"} ${t}`); if (!b) fehler++; };
const m = { t: 0.7, ri: 1, k: 0.4 };
const zl = [{ L: 12, winkel: -180, art: "umschlag" }, { L: 50, winkel: -60, art: "abkanten" }, { L: 126, winkel: 180, art: "umschlag" }, { L: 12, winkel: 0, art: "abkanten" }];
const { start, ops } = freiesProfil(0, zl, m), res = berechne(start, ops, m.t, m.ri, m.k);
const a = gehrungAchse(res, 1);
ok(a && Math.abs(Math.hypot(...a.dir) - 1) < 1e-9, "Achse = Schenkel A gefunden, Richtung normiert");
ok(a.rest === -1, "Folgeschenkel (Restbreite) liegt rechts der Achse (Biegung −60°)");
// Ebene: ein Punkt der Schnittebene erfüllt die Halbraum-Gleichung
const w = 45, vz = vorzeichen(a, "ende", false), L = 490, hr = halbraumLokal(a, "ende", vz, w, L);
const u = a.p[0] + 7, v = a.p[1] - 20, z = L + zVerschiebung(a, vz, w, u, v, [0, 0]);
const d = hr.normale[0] * (u - hr.punkt[0]) + hr.normale[1] * (v - hr.punkt[1]) + hr.normale[2] * (z - hr.punkt[2]);
ok(Math.abs(d) < 1e-9, "Netz-Verschiebung liegt exakt auf der Halbraum-Ebene");
ok(Math.abs(Math.hypot(...hr.normale) - 1) < 1e-9 && hr.normale[2] > 0, "Normale normiert, am Ende nach +z (entfernt das Ende)");
// aussen = Restseite länger, innen = kürzer (Ende)
const qRest = [a.p[0] + 0, a.p[1]]; // Punkt auf der Restseite: senkrecht rechts der Achse
const rechts = [a.p[0] + a.dir[1] * 10, a.p[1] - a.dir[0] * 10];
ok(zVerschiebung(a, vorzeichen(a, "ende", true), 45, ...rechts, [0, 0]) < 0 && zVerschiebung(a, vorzeichen(a, "ende", false), 45, ...rechts, [0, 0]) > 0, "Ende: innen kürzer, aussen länger auf der Restseite");
ok(zVerschiebung(a, vorzeichen(a, "start", true), 45, ...rechts, [0, 0]) > 0 && zVerschiebung(a, vorzeichen(a, "start", false), 45, ...rechts, [0, 0]) < 0, "Anfang: innen verlängert Richtung +z (kürzer), aussen kürzer in z");
const ebene = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] };
const hs = gehrungHalbraeume({ res, gehrung: { achse: 1, start: { innen: false }, ende: { innen: true } }, ebene, zStart: 0, zEnde: 490 });
ok(hs.length === 2 && hs[0].normale[2] < 0 && hs[1].normale[2] > 0, "Zwei Halbräume (Anfang/Ende) in Weltlage");
ok(gehrungHalbraeume({ res, gehrung: null, ebene, zStart: 0, zEnde: 1 }).length === 0, "Ohne Gehrung nichts");
// Ecklinie und Steckversatz
const ec = ecklinie(res, 1), la = res.pfad.filter((x) => x.typ === "linie");
const dist = (P, line) => { const d = [line.p2[0] - line.p1[0], line.p2[1] - line.p1[1]], n = Math.hypot(...d); return (d[0] * (P[1] - line.p1[1]) - d[1] * (P[0] - line.p1[0])) / n; };
ok(Math.abs(dist(ec, la[1])) < 1e-6 && Math.abs(dist(ec, la[2])) < 1e-6, "Ecklinie liegt auf beiden Schenkelgeraden");
const z2 = zl.map((x, i) => (i === 1 ? { ...x, L: x.L - 2 } : x)), pr2 = freiesProfil(0, z2, m), res2 = berechne(pr2.start, pr2.ops, m.t, m.ri, m.k);
const sv = steckVersatz(res, res2, m.t, 1, 0.1), Vm = ecklinie(res, 1), Vp = ecklinie(res2, 1);
const poly = (r, d) => profilPolygon(verschiebeProfil(blechQuerschnitt(r, m.t).profil, d[0], d[1]), 24);
ok(Math.hypot(...sv) > 0.7 && Math.hypot(...sv) < 8, `Steckversatz ${Math.hypot(...sv).toFixed(2)} mm (Blechdicke 0.7)`);
ok(!polygoneUeberlappen(poly(res, [-Vm[0], -Vm[1]]), poly(res2, [-Vp[0] + sv[0], -Vp[1] + sv[1]])), "Steckquerschnitt berührt den Hauptquerschnitt nicht (mit Spiel)");
ok(polygoneUeberlappen(poly(res, [-Vm[0], -Vm[1]]), poly(res2, [-Vp[0], -Vp[1]])), "Ohne Versatz überlappen sich die Querschnitte (Gegenprobe)");
// konisch: Verlassen des Nachbarn bei 96.6 % der Länge → der enge Endquerschnitt braucht etwas mehr Versatz als das Steckteil
const svk = steckVersatz(res, res2, m.t, 1, 0.1, 1 - 70 / 2070);
ok(Math.hypot(...svk) > Math.hypot(...sv) && Math.hypot(...svk) < Math.hypot(...sv) * 1.15, `Konischer Endversatz ${Math.hypot(...svk).toFixed(2)} mm > Steckteil ${Math.hypot(...sv).toFixed(2)} mm (aber < 15 % mehr)`);
console.log(fehler ? `${fehler} Fehler` : "Profilgehrung: alle Tests bestanden"); process.exit(fehler ? 1 : 0);
