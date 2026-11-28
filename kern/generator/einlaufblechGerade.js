// Produktgenerator «Einlaufblech gerade»: Profil Umschlag unten · Mass A · Biegung (180° − Winkel) · Restbreite · Umschlag oben.
// Je Stück der Massaufnahme EIN Bauteil, gelegt nach dem Grundriss der Aufnahme (kern/grundriss.js): Lage, Laufrichtung und
// Gehrungsecken (innen/aussen aus dem Knickwinkel) stammen daraus. Richtung wie in der App-Zeichnung: Wand links, Dachschräge rechts
// (Blick entlang der Laufrichtung), A-Schenkel zeigt nach unten – Startrichtung −90°; Umschlag unten rechts, Biegung rechts, Umschlag oben links.
import { pruefe } from "../austausch.js";
import { grundriss, ebeneStueck } from "../grundriss.js";

export function erzeuge(umschlag, opt = {}) {
  const dachseite = opt.dachseite === "rechts" ? "rechts" : "links"; // Seite der Laufrichtung, auf der die Dachschräge liegt
  const p = pruefe(umschlag);
  if (!p.ok || !p.cad) return { ok: false, fehler: p.ok ? ["Kein Generator für diese Art."] : p.fehler, warnungen: p.warnungen, teile: [] };
  const c = p.cad, u = c.umschlag_mm, warn = [...p.warnungen];
  // Zeichnung der App (Dachseite rechts); liegt die Dachschräge links, ist der Querschnitt gespiegelt (alle Drehrichtungen umgekehrt)
  const sp = dachseite === "rechts" ? 1 : -1, zeilen = [
    { L: u, winkel: -180 * sp, art: "umschlag" },
    { L: c.mass_a_mm, winkel: -(180 - c.winkel_grad) * sp, art: "abkanten" },
    { L: c.rest_mm, winkel: 180 * sp, art: "umschlag" },
    { L: u, winkel: 0, art: "abkanten" },
  ];
  const plan = grundriss(c.stuecke, [0, 0], { stoss: true, dachseite }), n = plan.length, basis = umschlag.titel || "Einlaufblech";
  // Steckende: an jedem geraden Stoss steckt ein Ende (enges Mass A − 2 mm, um die Blechdicke nach innen versetzt) in das Folgestück.
  // Montage von links (enge Seite rechts) = Stückende steckt; sonst steckt der Stückanfang des Folgestücks.
  const dA = Math.max(0, c.mass_a_mm - c.mass_a_eng_mm), steckVon = (i) => {
    const s = plan[i];
    if (s.ueberlappung > 0 && c.enge_seite === "rechts") return { seite: "ende", laenge: s.ueberlappung, dA };
    const v = plan[i - 1]; if (v && v.ueberlappung > 0 && c.enge_seite === "links") return { seite: "start", laenge: v.ueberlappung, dA };
    return null;
  };
  // Lasche an jeder Gehrungsecke (Überlappung wie im Naht-Werkzeug, gekröpft, 15 mm, innen am Nachbarblech) am zuerst montierten Stück:
  // Montage von links = Stück vor der Ecke (Stückende), von rechts = Stück nach der Ecke (Stückanfang).
  const laschen = new Map(), LASCHE = 15;
  plan.forEach((s, i) => { if (s.eckeEnde && c.stuecke[i].gehrung_rechts && plan[i + 1]?.eckeStart) { if (c.montage === "links") laschen.set(i, { ...(laschen.get(i) || {}), start: true }); else laschen.set(i + 1, { ...(laschen.get(i + 1) || {}), ende: true }); } });
  const teile = plan.map((s, i) => {
    const st = c.stuecke[i], gehr = {}, steck = steckVon(i);
    // Gehrung rechts = Stückende in Laufrichtung (Ebene liegt dort: z = 0 → "start"); links = Stückanfang (z = Länge → "ende")
    for (const [flag, ecke, seite] of [[st.gehrung_rechts, s.eckeEnde, "start"], [st.gehrung_links, s.eckeStart, "ende"]]) {
      if (!flag) continue;
      if (!ecke) { warn.push(`Stück ${i + 1}: Gehrung ohne Ecke im Grundriss (Winkel 0°) – gerader Schnitt.`); continue; }
      gehr[seite] = { innen: ecke.typ === "innen" }; gehr.winkel = ecke.halb;
    }
    const gehrung = gehr.start || gehr.ende ? { achse: 1, winkel: gehr.winkel ?? 45, start: gehr.start ?? null, ende: gehr.ende ?? null, ...(laschen.get(i) ? { lasche: { ...laschen.get(i), laenge: LASCHE } } : {}) } : null;
    const art = (e) => (e ? (e.typ === "innen" ? "Innenecke" : "Aussenecke") : "");
    const notiz = gehrung ? `Gehrung ${gehrung.winkel}°: ${[st.gehrung_links && s.eckeStart ? "Anfang " + art(s.eckeStart) : "", st.gehrung_rechts && s.eckeEnde ? "Ende " + art(s.eckeEnde) : ""].filter(Boolean).join(", ")} (aus dem Grundriss der Massaufnahme).${gehrung?.lasche ? ` Lasche ${LASCHE} mm gekröpft am ${gehrung.lasche.start ? "Ende" : "Anfang"} (zuerst montiert, innen am Nachbarblech).` : ""}` : "";
    const steckNotiz = steck ? `Konisch verjüngt zum ${steck.seite === "ende" ? "Stückende" : "Stückanfang"} (Mass A − ${steck.dA} mm, nach innen versetzt): steckt auf ${steck.laenge} mm Länge ins Nachbarstück.` : "";
    return {
      name: `${basis} ${i + 1}/${n} · ${s.laenge} mm`, blattname: `${basis} · ${s.laenge} mm${gehrung ? " · Gehrung" : ""}${steck ? " · Steckende " + (steck.seite === "ende" ? "hinten" : "vorn") : ""}`, komponente: `${basis} (Massaufnahme ${umschlag.quelle.id})`,
      start: -90, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, staerke: c.dicke_mm, notiz: [notiz, steckNotiz].filter(Boolean).join(" "),
      ebeneFrei: ebeneStueck(s), frei: { achse: 1 }, gehrung, steck,
      herkunft: { system: umschlag.quelle.system, messaufnahmeId: umschlag.quelle.id, projektId: umschlag.projekt.id, schema: umschlag.schema, version: umschlag.version,
        stand: umschlag.quelle.aktualisiert, art: umschlag.art, dachseite, schluessel: "#" + i, staerke: c.dicke_mm, start: -90, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, gehrung, steck },
    };
  });
  return { ok: true, fehler: [], warnungen: warn.filter((w) => !/Gehrung: 45°-Schnitt|Stücke mit Gehrung/.test(w)), teile, plan };
}
