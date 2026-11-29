// Stirnlaschen (Flansch/Umschlag/Baustein an den Stirnkanten eines Blechprofils, kern/stirnflansch.js) als exakte Körper für den CAD-Kern.
// Jede Lasche = Querschnitt (blechQuerschnitt des Laschenpfads, mit exakten Bögen) über die gerade Schenkellänge extrudiert; die Gehrung zu einer
// Nachbarlasche (gleiche Stirnseite, an der Biegung) schneidet die Enden in der Winkelhalbierenden (Halbraum, wie gehrungVersatz im Netz).
// Rein: liefert Kern-Kommandos in Weltkoordinaten.
import { blechQuerschnitt } from "./blech.js";
import { gehrungVersatz } from "../stirnflansch.js";

const hyp = Math.hypot;
// ebene { o, u, v, n } (Profilebene), versatz = Versatz des Querschnitts in der Ebene, zStart/zEnde = Lage der Stirnflächen entlang n.
// Rückgabe: [{ ende, schenkel, kommando (extrusion), schnitte: [{ punkt, normale }] (Halbräume: entfernen die Seite der Normale) }]
export function stirnLaschenBau({ laschen, t, ebene: E, versatz = [0, 0], zStart, zEnde }) {
  const wl = (a) => [0, 1, 2].map((i) => E.u[i] * a[0] + E.v[i] * a[1] + E.n[i] * a[2]), wp = (a) => wl(a).map((x, i) => x + E.o[i]);
  const out = [];
  for (const l of laschen) {
    if (!l.pfad || l.quetschListe?.length) continue;
    const sg = l.ende === "S1" ? -1 : 1, zz = l.ende === "S1" ? zStart : zEnde, len = hyp(l.p2[0] - l.p1[0], l.p2[1] - l.p1[1]), d = [(l.p2[0] - l.p1[0]) / len, (l.p2[1] - l.p1[1]) / len];
    const pE = sg > 0 ? l.p2 : l.p1, eyL = [-d[1], d[0]];
    // lokale Laschenachsen: x = Fortsetzung der Blechebene (±Länge), y = links der Schenkelrichtung, n = x × y = −sg·d (Extrusion läuft vom Schenkelende zurück)
    const kommando = { op: "extrusion", profil: blechQuerschnitt({ pfad: l.pfad }, t).profil, hoehe: len, ebene: { ursprung: wp([pE[0] + versatz[0], pE[1] + versatz[1], zz]), x: wl([0, 0, sg]), n: wl([-sg * d[0], -sg * d[1], 0]) } };
    const schnitte = [], pkt = (x) => [l.p1[0] + versatz[0] + d[0] * x, l.p1[1] + versatz[1] + d[1] * x, zz];
    if (l.gehrungEnde) {   // Ende (x = len + g(v)): g(v) linear in der Höhe v (Klammer der Ebene bei v ≈ 0 vernachlässigt)
      const g1 = gehrungVersatz(l.gehrungEnde, 1), sl = gehrungVersatz(l.gehrungEnde, 2) - g1;
      schnitte.push({ punkt: wp(pkt(len + g1 - sl)), normale: wl([d[0] - sl * eyL[0], d[1] - sl * eyL[1], 0]) });
    }
    if (l.gehrungStart) {  // Anfang (x = −g(v))
      const g1 = gehrungVersatz(l.gehrungStart, 1), sl = gehrungVersatz(l.gehrungStart, 2) - g1;
      schnitte.push({ punkt: wp(pkt(-(g1 - sl))), normale: wl([-d[0] - sl * eyL[0], -d[1] - sl * eyL[1], 0]) });
    }
    out.push({ ende: l.ende, schenkel: l.schenkel, kommando, schnitte: schnitte.map((s) => ({ punkt: s.punkt, normale: (() => { const n = hyp(...s.normale); return s.normale.map((x) => x / n); })() })) });
  }
  return out;
}
