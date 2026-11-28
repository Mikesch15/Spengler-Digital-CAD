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
export function gehrungHalbraeume({ res, gehrung, ebene, versatz = [0, 0], zStart, zEnde }) {
  if (!gehrung) return [];
  const achse = gehrungAchse(res, gehrung.achse ?? 1); if (!achse) throw new Error("Gehrung: Schenkel der Achse nicht gefunden");
  const w = gehrung.winkel ?? 45, out = [];
  for (const [ende, zz] of [["start", zStart], ["ende", zEnde]]) {
    const e = gehrung[ende]; if (!e) continue;
    const h = halbraumLokal(achse, ende, vorzeichen(achse, ende, !!e.innen), w, zz, versatz);
    const wl = (a) => [0, 1, 2].map((i) => ebene.u[i] * a[0] + ebene.v[i] * a[1] + ebene.n[i] * a[2]);
    out.push({ punkt: wl(h.punkt).map((x, i) => x + ebene.o[i]), normale: wl(h.normale) });
  }
  return out;
}
