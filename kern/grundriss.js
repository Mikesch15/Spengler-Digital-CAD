// Grundriss einer Einlaufblech-Massaufnahme (wie generateEbkGrundriss der App): Stücke werden Ende an Ende gelegt,
// `winkel` = Richtungsänderung NACH dem Stück in Grad, positiv = im Uhrzeigersinn (Bildschirm, y nach unten) = Rechtsknick
// in Laufrichtung. Das Profil liegt (wie in der Schnittzeichnung der App: Wand links, Dachschräge rechts) auf der RECHTEN Seite
// der Laufrichtung → Rechtsknick = Innenecke, Linksknick = Aussenecke. Rein.
// opt.dachseite: "rechts" (Standard) | "links" = Seite der Laufrichtung, auf der das Profil (Dachschräge) liegt: Knick zur Dachseite = Innenecke.
// opt.stoss = true: gerade Stösse überlappen (Folgestück beginnt um die Stoss/Stoss-Länge weiter, nicht am Stückende); an Gehrungsecken
// und Knicken beginnt das Folgestück am Stückende (Ecklinie). Standard (false) = Grundriss der App: Ende an Ende.
export function grundriss(stuecke, start = [0, 0], opt = {}) {
  let x = start[0], y = start[1], dir = 0;
  const out = [];
  stuecke.forEach((p, i) => {
    const l = Number(p.laenge_mm ?? p.laenge) || 0, w = Number(p.winkel_grad ?? p.winkel) || 0, rad = (dir * Math.PI) / 180, st = Number(p.stoss_mm ?? p.stossStoss) || 0;
    const a = [x, y], b = [a[0] + l * Math.cos(rad), a[1] + l * Math.sin(rad)];
    const gerade = opt.stoss && w === 0 && st > 0 && st < l && i < stuecke.length - 1 && !(p.gehrung_rechts ?? p.gehrungRechts);
    out.push({ i, start: a, ende: b, richtung: dir, laenge: l, winkelNach: w, ueberlappung: gerade ? l - st : 0 });
    if (gerade) { x = a[0] + st * Math.cos(rad); y = a[1] + st * Math.sin(rad); } else { x = b[0]; y = b[1]; }
    dir += w;
  });
  // Ecken: Gehrung rechts am Stück i (Winkel ≠ 0) bildet mit dem Folgestück eine Ecke
  out.forEach((s, i) => {
    const p = stuecke[i], n = out[i + 1], q = stuecke[i + 1];
    s.eckeEnde = null; s.eckeStart = s.eckeStart ?? null;
    const gl = !!(p.gehrung_rechts ?? p.gehrungRechts), w = s.winkelNach;
    if (gl && w !== 0) {
      const innen = opt.dachseite === "links" ? w < 0 : w > 0, ecke = { typ: innen ? "innen" : "aussen", winkel: Math.abs(w), halb: Math.abs(w) / 2 };
      s.eckeEnde = ecke;
      if (n && (q.gehrung_links ?? q.gehrungLinks)) n.eckeStart = ecke;
    }
  });
  return out;
}
// Plan-Koordinaten (x, y) → Welt (x, 0, y): Aufsicht, y nach unten wie im Bildschirm der App (Z zeigt in der Draufsicht nach unten)
// Querschnittsebene eines Stücks: Ursprung am Stückende, u = rechte Seite der Laufrichtung, v = oben, Normale = −Laufrichtung
// (Extrusion läuft rückwärts zum Stückanfang). So sieht man den Querschnitt beim Blick entlang der Laufrichtung: Wand links, Dachseite rechts.
export function ebeneStueck(s) {
  const t = (s.richtung * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t);
  return { o: [s.ende[0], 0, s.ende[1]], u: [-sn, 0, c], v: [0, 1, 0] };
}
