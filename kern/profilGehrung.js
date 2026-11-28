// Gehrung (Schrägschnitt) an den Enden eines extrudierten Blechprofils. Rein.
// Die Schnittebene enthält die Achse = Gerade des Schenkels k im Querschnitt (Ecklinie) und ist um `winkel` (45° = Ecke 90°)
// aus der Querschnittsebene gekippt: z = zEnde + vz · tan(winkel) · q(u, v), q = vorzeichenbehaftete Entfernung von der Achse
// (links der Schenkelrichtung positiv). Die Länge des Teils gilt auf der Achse. Lokale Koordinaten: (u, v) der Skizzenebene
// (inkl. Versatz), z entlang der Extrusion.
// Ecke «innen» = der Schenkel nach der Achse (z. B. Dachseite) liegt auf der Innenseite der Ecke → dort kürzer; «aussen» → dort länger.

// Geraden (Schenkel) des Pfads in Reihenfolge: je Schenkel eine Linie (Bögen der Biegungen dazwischen)
export function schenkelLinien(res) { return (res?.pfad || []).filter((s) => s.typ === "linie"); }

export function gehrungAchse(res, k = 1) {
  const l = schenkelLinien(res), a = l[k]; if (!a) return null;
  const dx = a.p2[0] - a.p1[0], dy = a.p2[1] - a.p1[1], n = Math.hypot(dx, dy) || 1, dir = [dx / n, dy / n];
  const b = l[k + 1], eb = b ? [b.p2[0] - b.p1[0], b.p2[1] - b.p1[1]] : null;
  const kreuz = eb ? dir[0] * eb[1] - dir[1] * eb[0] : 0;
  return { p: a.p1.slice(), dir, rest: kreuz >= 0 ? 1 : -1 }; // rest: Seite (links = +1) des Folgeschenkels
}

// Vorzeichen vz je Ende und Eckenart
export function vorzeichen(achse, ende, innen) {
  const s = ende === "ende" ? (innen ? -1 : 1) : (innen ? 1 : -1);
  return s * achse.rest;
}

// Entfernung q eines Punkts (u, v) von der Achse (versatz = Versatz der Kontur gegenüber res)
export const qVon = (achse, u, v, versatz = [0, 0]) => achse.dir[0] * (v - achse.p[1] - versatz[1]) - achse.dir[1] * (u - achse.p[0] - versatz[0]);

// z-Verschiebung eines Endflächen-Punkts (für das Anzeige-Netz)
export const zVerschiebung = (achse, vz, winkel, u, v, versatz) => vz * Math.tan((winkel * Math.PI) / 180) * qVon(achse, u, v, versatz);

// Halbraum zum Wegschneiden (lokal): Punkt auf der Achse am Ende, Normale zeigt auf die entfernte Seite
export function halbraumLokal(achse, ende, vz, winkel, zEnde, versatz = [0, 0]) {
  const t = vz * Math.tan((winkel * Math.PI) / 180), g = [t * achse.dir[1], -t * achse.dir[0], 1], l = Math.hypot(...g), sg = ende === "ende" ? 1 : -1;
  return { punkt: [achse.p[0] + versatz[0], achse.p[1] + versatz[1], zEnde], normale: g.map((x) => (sg * x) / l) };
}

// Alle Halbräume eines Bauteils in Weltlage: gehrung = { achse: k, winkel?, start?: {innen}, ende?: {innen} }
// ebene {o,u,v,n}; zStart/zEnde = Lage der Boden-/Deckfläche der Extrusion entlang n
export function gehrungHalbraum({ res, gehrung, ende, ebene, versatz = [0, 0], z }) {
  const achse = gehrungAchse(res, gehrung.achse ?? 1); if (!achse) throw new Error("Gehrung: Schenkel der Achse nicht gefunden");
  const e = gehrung[ende]; if (!e) return null;
  const h = halbraumLokal(achse, ende, vorzeichen(achse, ende, !!e.innen), gehrung.winkel ?? 45, z, versatz);
  const wl = (a) => [0, 1, 2].map((i) => ebene.u[i] * a[0] + ebene.v[i] * a[1] + ebene.n[i] * a[2]);
  return { punkt: wl(h.punkt).map((x, i) => x + ebene.o[i]), normale: wl(h.normale) };
}
export function gehrungHalbraeume({ res, gehrung, ebene, versatz = [0, 0], zStart, zEnde }) {
  if (!gehrung) return [];
  return [["start", zStart], ["ende", zEnde]].map(([ende, z]) => gehrungHalbraum({ res, gehrung, ende, ebene, versatz, z })).filter(Boolean);
}

// Ecklinie = Schnittpunkt der Geraden der Schenkel k und k+1 im Querschnitt (Fallback: Ende des Schenkels k)
export function ecklinie(res, k = 1) {
  const l = schenkelLinien(res), a = l[k], b = l[k + 1]; if (!a) return [0, 0];
  const d1 = [a.p2[0] - a.p1[0], a.p2[1] - a.p1[1]];
  if (b) { const d2 = [b.p2[0] - b.p1[0], b.p2[1] - b.p1[1]], kr = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(kr) > 1e-9) { const t = ((b.p1[0] - a.p1[0]) * d2[1] - (b.p1[1] - a.p1[1]) * d2[0]) / kr; return [a.p1[0] + t * d1[0], a.p1[1] + t * d1[1]]; } }
  return a.p2.slice();
}

// Steckende: ein Blechende, das in das Nachbarstück (gleiches Profil) hineinpasst. Der Querschnitt des Steckendes (res2, z. B. Schenkel k kürzer)
// wird mit der Ecklinie auf die Ecklinie des Nachbarn gelegt und entlang der Winkelhalbierenden nach innen (Seite des Folgeschenkels)
// geschoben, bis sich beide Blechquerschnitte (Umschläge, Biegungen inklusive) nicht mehr berühren, plus Spiel.
// Rückgabe: Versatz [du, dv] des Steckquerschnitts gegenüber «Ecklinie auf Ecklinie».
import { blechQuerschnitt, verschiebeProfil } from "./cad/blech.js";
import { profilPolygon } from "./cad/skizzeProfile.js";

const imPolygon = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const kreuzen = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
// Berühren/überlappen sich zwei Polygone (Flächen)? Kantenkreuzung oder ein Eckpunkt im anderen
export function polygoneUeberlappen(A, B) {
  const abb = (P) => P.reduce((r, [x, y]) => [Math.min(r[0], x), Math.min(r[1], y), Math.max(r[2], x), Math.max(r[3], y)], [1e30, 1e30, -1e30, -1e30]), a = abb(A), b = abb(B);
  if (a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]) return false;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (kreuzen(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  return imPolygon(B, ...A[0]) || imPolygon(A, ...B[0]);
}
// anteil: Stelle des Stückes (0 = breites Ende, 1 = enges Ende), an der das Stück den Nachbarn erst verlässt (Beginn der Überlappung); der Querschnitt dort ist
// die lineare Mischung aus breitem und engem Querschnitt (konisches Stück). anteil = 1: Steckteil mit konstantem engen Querschnitt.
export function steckVersatz(res, res2, t, k = 1, spiel = 0.1, anteil = 1) {
  const a = gehrungAchse(res, k), l = schenkelLinien(res), b = l[k + 1]; if (!a || !b) return [0, 0];
  const nrm = (p) => { const d = [p.p2[0] - p.p1[0], p.p2[1] - p.p1[1]], n = Math.hypot(...d); return [(-d[1] / n) * a.rest, (d[0] / n) * a.rest]; };
  const na = nrm(l[k]), nb = nrm(b), bis = [na[0] + nb[0], na[1] + nb[1]], bl = Math.hypot(...bis); if (bl < 1e-9) return [0, 0];
  const dir = [bis[0] / bl, bis[1] / bl], Vm = ecklinie(res, k), Vp = ecklinie(res2, k);
  const polyVon = (r, d) => profilPolygon(verschiebeProfil(blechQuerschnitt(r, t).profil, d[0], d[1]), 24), P1 = polyVon(res, [-Vm[0], -Vm[1]]);
  const mische = (Q) => (anteil >= 1 || Q.length !== P1.length ? Q : Q.map((q, i) => [P1[i][0] + (q[0] - P1[i][0]) * anteil, P1[i][1] + (q[1] - P1[i][1]) * anteil]));
  let s = 0; for (; s <= 10 * t; s += 0.02) { if (!polygoneUeberlappen(P1, mische(polyVon(res2, [-Vp[0] + dir[0] * s, -Vp[1] + dir[1] * s])))) break; }
  return [dir[0] * (s + spiel), dir[1] * (s + spiel)];
}

// Querschnitt in der Schnittebene der Gehrung (Ebene P): jeder Punkt (u, v) des Querschnitts liegt bei z = zc + vz·tan(w)·q(u, v). In der Ebene
// P (Basis e1 = Achsrichtung, e2 = senkrecht dazu geneigt) hat er die 2D-Koordinaten (a, q·sqrt(1 + s²)), s = vz·tan(w).
// Rückgabe: Abbildung f(u, v) → [a, b] und die Ebene P in lokalen Koordinaten (Ursprung p, Richtungen e1, e2, Normale).
export function gehrungSchnittEbene(achse, vz, winkel, zc, versatz = [0, 0]) {
  const s = vz * Math.tan((winkel * Math.PI) / 180), k = Math.sqrt(1 + s * s), d = achse.dir, perp = [-d[1], d[0]];
  const p = [achse.p[0] + versatz[0], achse.p[1] + versatz[1]];
  const abb = (u, v) => [d[0] * (u - p[0]) + d[1] * (v - p[1]), (d[0] * (v - p[1]) - d[1] * (u - p[0])) * k];
  const e1 = [d[0], d[1], 0], e2 = [perp[0] / k, perp[1] / k, s / k];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  return { abb, ursprung: [p[0], p[1], zc], e1, e2, n };
}
