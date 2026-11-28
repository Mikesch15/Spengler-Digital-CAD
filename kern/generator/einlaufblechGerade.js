// Produktgenerator «Einlaufblech gerade»: Profil Umschlag unten · Mass A · Biegung (180° − Winkel) · Restbreite · Umschlag oben.
// Je Stück der Massaufnahme EIN Bauteil, gelegt nach dem Grundriss der Aufnahme (kern/grundriss.js): Lage, Laufrichtung und
// Gehrungsecken (innen/aussen aus dem Knickwinkel) stammen daraus. Richtung wie in der App-Zeichnung: Wand links, Dachschräge rechts
// (Blick entlang der Laufrichtung), A-Schenkel zeigt nach unten – Startrichtung −90°; Umschlag unten rechts, Biegung rechts, Umschlag oben links.
import { pruefe } from "../austausch.js";
import { grundriss, ebeneStueck } from "../grundriss.js";

export function erzeuge(umschlag) {
  const p = pruefe(umschlag);
  if (!p.ok || !p.cad) return { ok: false, fehler: p.ok ? ["Kein Generator für diese Art."] : p.fehler, warnungen: p.warnungen, teile: [] };
  const c = p.cad, u = c.umschlag_mm, warn = [...p.warnungen];
  const zeilen = [
    { L: u, winkel: -180, art: "umschlag" },
    { L: c.mass_a_mm, winkel: -(180 - c.winkel_grad), art: "abkanten" },
    { L: c.rest_mm, winkel: 180, art: "umschlag" },
    { L: u, winkel: 0, art: "abkanten" },
  ];
  const plan = grundriss(c.stuecke), n = plan.length, basis = umschlag.titel || "Einlaufblech";
  const teile = plan.map((s, i) => {
    const st = c.stuecke[i], gehr = {};
    // Gehrung rechts = Stückende in Laufrichtung (Ebene liegt dort: z = 0 → "start"); links = Stückanfang (z = Länge → "ende")
    for (const [flag, ecke, seite] of [[st.gehrung_rechts, s.eckeEnde, "start"], [st.gehrung_links, s.eckeStart, "ende"]]) {
      if (!flag) continue;
      if (!ecke) { warn.push(`Stück ${i + 1}: Gehrung ohne Ecke im Grundriss (Winkel 0°) – gerader Schnitt.`); continue; }
      gehr[seite] = { innen: ecke.typ === "innen" }; gehr.winkel = ecke.halb;
    }
    const gehrung = gehr.start || gehr.ende ? { achse: 1, winkel: gehr.winkel ?? 45, start: gehr.start ?? null, ende: gehr.ende ?? null } : null;
    const art = (e) => (e ? (e.typ === "innen" ? "Innenecke" : "Aussenecke") : "");
    const notiz = gehrung ? `Gehrung ${gehrung.winkel}°: ${[st.gehrung_links && s.eckeStart ? "Anfang " + art(s.eckeStart) : "", st.gehrung_rechts && s.eckeEnde ? "Ende " + art(s.eckeEnde) : ""].filter(Boolean).join(", ")} (aus dem Grundriss der Massaufnahme).` : "";
    return {
      name: `${basis} ${i + 1}/${n} · ${s.laenge} mm`, komponente: `${basis} (Massaufnahme ${umschlag.quelle.id})`,
      start: -90, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, staerke: c.dicke_mm, notiz,
      ebeneFrei: ebeneStueck(s), frei: { achse: 1 }, gehrung,
      herkunft: { system: umschlag.quelle.system, messaufnahmeId: umschlag.quelle.id, projektId: umschlag.projekt.id, schema: umschlag.schema, version: umschlag.version,
        stand: umschlag.quelle.aktualisiert, art: umschlag.art, schluessel: "#" + i, staerke: c.dicke_mm, start: -90, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, gehrung },
    };
  });
  return { ok: true, fehler: [], warnungen: warn.filter((w) => !/Gehrung: 45°-Schnitt|Stücke mit Gehrung/.test(w)), teile, plan };
}
