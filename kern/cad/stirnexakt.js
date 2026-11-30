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
    if (!l.pfad) continue;
    const sg = l.ende === "S1" ? -1 : 1, zz = l.ende === "S1" ? zStart : zEnde, len = hyp(l.p2[0] - l.p1[0], l.p2[1] - l.p1[1]), d = [(l.p2[0] - l.p1[0]) / len, (l.p2[1] - l.p1[1]) / len];
    // Quetschfalte an der Ecke: die Lasche endet in der Ebene durch die Ecklinie (bei der Stirn-Quetschfalte steht sie senkrecht zur Lasche: cot = 0)
    let xa = 0, xb = len;
    for (const q of l.quetschListe || []) {
      if (Math.abs(q.cotLasche) > 1e-6) throw new Error("schräge Stirn-Quetschfalte noch nicht exakt");
      const zO = (q.S[0] - l.p1[0]) * d[0] + (q.S[1] - l.p1[1]) * d[1]; if (q.seite === "nach") xb = zO; else xa = zO;
    }
    const pE = sg > 0 ? [l.p1[0] + d[0] * xb, l.p1[1] + d[1] * xb] : [l.p1[0] + d[0] * xa, l.p1[1] + d[1] * xa], eyL = [-d[1], d[0]];
    // lokale Laschenachsen: x = Fortsetzung der Blechebene (±Länge), y = links der Schenkelrichtung, n = x × y = −sg·d (Extrusion läuft vom Schenkelende zurück)
    const kommando = { op: "extrusion", profil: blechQuerschnitt({ pfad: l.pfad }, t).profil, hoehe: xb - xa, ebene: { ursprung: wp([pE[0] + versatz[0], pE[1] + versatz[1], zz]), x: wl([0, 0, sg]), n: wl([-sg * d[0], -sg * d[1], 0]) } };
    const schnitte = [], pkt = (x) => [l.p1[0] + versatz[0] + d[0] * x, l.p1[1] + versatz[1] + d[1] * x, zz];
    if (l.gehrungEnde) {   // Ende (x = len + g(v)): g(v) linear in der Höhe v (Klammer der Ebene bei v ≈ 0 vernachlässigt)
      const g1 = gehrungVersatz(l.gehrungEnde, 1), sl = gehrungVersatz(l.gehrungEnde, 2) - g1;
      schnitte.push({ punkt: wp(pkt(len + g1 - sl)), normale: wl([d[0] - sl * eyL[0], d[1] - sl * eyL[1], 0]) });
    }
    if (l.gehrungStart) {  // Anfang (x = −g(v))
      const g1 = gehrungVersatz(l.gehrungStart, 1), sl = gehrungVersatz(l.gehrungStart, 2) - g1;
      schnitte.push({ punkt: wp(pkt(-(g1 - sl))), normale: wl([-d[0] - sl * eyL[0], -d[1] - sl * eyL[1], 0]) });
    }
    // Gehrung 45° (Endzugabe am Umschlag des Profils): schräger Schnitt der Lasche (Ebene senkrecht zur Blechfläche, 45° in der Draufsicht) und Kerbe im Umschlag-Schenkel
    const kerben = [], schr = [];
    for (const [seite, mt] of [["start", l.mitreStart], ["ende", l.mitreEnde]]) {
      if (!mt) continue;
      const st = seite === "start", sa = st ? -mt.g / 2 : len + mt.g / 2, kk = mt.tiefe / mt.W, e = st ? [d[0] * kk, d[1] * kk, sg] : [-d[0] * kk, -d[1] * kk, sg], pS = wp(pkt(sa)), grad = e.map((v) => v / Math.hypot(...e));
      schr.push({ punkt: pS, normale: wl(grad.map((v) => -v)) });   // Lasche: nur die Seite mit f ≥ 0 bleibt
      if (!mt.nb) continue;
      const nd = [mt.nb.p2[0] - mt.nb.p1[0], mt.nb.p2[1] - mt.nb.p1[1]], nl = hyp(...nd) || 1, nu = [nd[0] / nl, nd[1] / nl], nn = [-nu[1], nu[0]], h = t / 2 + 0.03;
      const q = (a, b2) => [mt.nb.p1[0] + versatz[0] + nu[0] * a + nn[0] * b2, mt.nb.p1[1] + versatz[1] + nu[1] * a + nn[1] * b2];
      const poly = [q(-0.2, -h), q(nl + 0.2, -h), q(nl + 0.2, h), q(-0.2, h)], D = mt.tiefe, z0 = sg > 0 ? zz - D : zz - 0.5, hoch = D + 0.5;
      kerben.push({ kommando: { op: "extrusion", profil: { start: poly[0], segmente: [...poly.slice(1), poly[0]].map((p) => ({ bis: p })) }, ebene: { ursprung: wp([0, 0, z0]), x: wl([1, 0, 0]), n: wl([0, 0, 1]) }, hoehe: hoch }, schnitt: { punkt: pS, normale: wl(grad.map((v) => -v)) } });   // Kerbe: nur der Teil mit f ≥ 0 (dort gewinnt die Endzugabe) wird aus dem Umschlag-Schenkel geschnitten
    }
    schnitte.push(...schr);
    out.push({ kerben, ende: l.ende, schenkel: l.schenkel, kommando, schnitte: schnitte.map((s) => ({ punkt: s.punkt, normale: (() => { const n = hyp(...s.normale); return s.normale.map((x) => x / n); })() })) });
  }
  return out;
}

// Wand an der Stirn-Quetschfalte (Rechnung wie stirnWandVor im Netz, Schnittebene senkrecht: cot = 0): Die Wand reicht an der Ecke um `us` über die Stirn hinaus
// (Endfläche bei zO), vor der Ecke läuft die Endfläche in einer Rampe über die Biegezone `tangW` zurück zur Stirn. Rückgabe je Stirn: pad (Verlängerung) und Keile
// (Prismen aus einem Viereck in der (s, zrel)-Ebene), die vom verlängerten Körper abgezogen werden.
export function stirnWandKeile({ laschen, ebene: E, versatz = [0, 0], zStart, zEnde, gross = 1000 }) {
  const wl = (a) => [0, 1, 2].map((i) => E.u[i] * a[0] + E.v[i] * a[1] + E.n[i] * a[2]), wp = (a) => wl(a).map((x, i) => x + E.o[i]);
  const pad = { S1: 0, S2: 0 }, keile = [];
  for (const l of laschen) for (const q of l.quetschListe || []) {
    if (Math.abs(q.cotWand) > 1e-6) throw new Error("schräge Stirn-Quetschfalte noch nicht exakt");
    const S1 = q.ende === "S1", dir = S1 ? -1 : 1, zE = S1 ? zStart : zEnde, us = q.us, tang = Math.max(q.tangW, 1e-6), w = q.wandRichtung;
    pad[q.ende] = Math.max(pad[q.ende], us);
    // Schenkelrichtungen weg von der Ecke S: Lasche-Schenkel (−dA bzw. dA je nach Seite) und Wand-Schenkel (aus dem Profil über l.nach/vor bekannt: Gegenrichtung zu w ist der Lasche-Schenkel)
    const uA = [-q.dA[0] * (q.seite === "nach" ? 1 : -1), -q.dA[1] * (q.seite === "nach" ? 1 : -1)], uB = q.wandSchenkel;
    for (const u of [uA, uB]) {
      if (!u) continue;
      const k = u[0] * w[0] + u[1] * w[1]; if (k > -1e-6) continue;   // out = k·s wächst nicht ins Negative: kein Rückgang der Endfläche
      const st = tang / -k, X = [u[0], u[1], 0], Yv = [0, 0, dir], n = [u[1] * dir, -u[0] * dir, 0];
      const O = [q.S[0] + versatz[0] - n[0] * gross, q.S[1] + versatz[1] - n[1] * gross, zE];
      keile.push({ ende: q.ende, kommando: { op: "extrusion", profil: { start: [gross, 0], segmente: [{ bis: [st, 0] }, { bis: [0, us] }, { bis: [gross, us] }] }, hoehe: 2 * gross, ebene: { ursprung: wp(O), x: wl(X), n: wl(n) } } });
    }
  }
  return { pad, keile };
}
