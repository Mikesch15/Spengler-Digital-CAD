// Produktgenerator «Mauerabdeckung»: Querschnitt wie die Zeichnung der App (Blick entlang der Laufrichtung, Schenkel «links» links):
// Saum · Umschlag links (135°) · Schenkel links · Deckfläche (mit Gefälle) · Schenkel rechts · Umschlag rechts (90°) · Saum.
// Je Stück der Verlaufsliste ein Bauteil, gelegt nach dem Grundriss (kern/grundriss.js); Gehrung senkrecht (Schenkel links als Achse).
import { pruefe } from "../austausch.js";
import { grundriss, ebeneStueck } from "../grundriss.js";

// Zeilen (CAD: Winkel gegen den Uhrzeigersinn, y oben) aus den Bildschirm-Richtungen der App (y unten, im Uhrzeigersinn).
export function profilZeilen(pr) {
  const g = pr.gef, wL = pr.wL, wR = pr.wR;
  // Bildschirm-Abbiegewinkel (im Uhrzeigersinn) nach jedem Schenkel; CAD = Vorzeichen umgekehrt
  const drehS = [-180, 135, wL, wR, 90, 180, 0];
  const L = [pr.saum, pr.umL, pr.hL, pr.breite, pr.hR, pr.umR, pr.saum];
  const art = ["umschlag", "abkanten", "abkanten", "abkanten", "abkanten", "umschlag", "abkanten"];
  const zeilen = L.map((l, i) => ({ L: l, winkel: -drehS[i] || 0, art: art[i] }));
  const startS = g + 45 - wL;   // Bildschirm-Richtung des ersten Schenkels (Saum Richtung Umschlag-Knick)
  return { zeilen: zeilen.filter((z) => z.L > 0 || true), start: -startS };
}

export function erzeuge(umschlag, opt = {}) {
  const dachseite = opt.dachseite === "links" ? "links" : "rechts";
  const p = pruefe(umschlag);
  if (!p.ok || !p.cad) return { ok: false, fehler: p.ok ? ["Kein Generator für diese Art."] : p.fehler, warnungen: p.warnungen, teile: [] };
  const c = p.cad, warn = [...p.warnungen], { zeilen, start } = profilZeilen(c.profil);
  const plan = grundriss(c.stuecke, [0, 0], { dachseite }), n = plan.length, basis = umschlag.titel || "Mauerabdeckung";
  const teile = plan.map((s, i) => {
    const st = c.stuecke[i], gehr = {};
    for (const [flag, ecke, seite] of [[st.gehrung_rechts, s.eckeEnde, "start"], [st.gehrung_links, s.eckeStart, "ende"]]) {
      if (!flag) continue;
      if (!ecke) { warn.push(`Stück ${i + 1}: Gehrung ohne Ecke im Grundriss – gerader Schnitt.`); continue; }
      gehr[seite] = { innen: ecke.typ === "innen" }; gehr.winkel = ecke.halb;
    }
    const gehrung = gehr.start || gehr.ende ? { achse: 2, winkel: gehr.winkel ?? 45, start: gehr.start ?? null, ende: gehr.ende ?? null } : null;
    return {
      name: `${basis} ${i + 1}/${n} · ${s.laenge} mm`, blattname: `${basis} · ${s.laenge} mm${gehrung ? " · Gehrung" : ""}`, komponente: `${basis} (Massaufnahme ${umschlag.quelle.id})`,
      start, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, staerke: c.dicke_mm,
      notiz: gehrung ? `Gehrung ${gehrung.winkel}° (aus dem Grundriss der Massaufnahme), senkrechter Schnitt.` : "",
      ebeneFrei: ebeneStueck(s), frei: { achse: 2 }, gehrung, steck: null, endumschlag: null,
      herkunft: { system: umschlag.quelle.system, messaufnahmeId: umschlag.quelle.id, projektId: umschlag.projekt.id, schema: umschlag.schema, version: umschlag.version,
        stand: umschlag.quelle.aktualisiert, art: umschlag.art, dachseite, schluessel: "#" + i, staerke: c.dicke_mm, start, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, gehrung, steck: null, endumschlag: null },
    };
  });
  return { ok: true, fehler: [], warnungen: warn, teile, plan };
}
