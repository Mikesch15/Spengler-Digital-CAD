// Produktgenerator «Einlaufblech gerade» und «Einlaufblech konisch» (gleiche Bauweise; beim konischen Blech verläuft Mass A über die Stücklänge von links nach rechts): Profil Umschlag unten · Mass A · Biegung (180° − Winkel) · Restbreite · Umschlag oben.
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
  const sp = dachseite === "rechts" ? 1 : -1, zeilenFuer = (A, ref = A) => [
    { L: u, winkel: -180 * sp, art: "umschlag" },
    { L: A, winkel: -(180 - c.winkel_grad) * sp, art: "abkanten" },
    { L: Math.max(0.1, c.abwicklung_mm - ref - 2 * u), winkel: 180 * sp, art: "umschlag" },   // Restbreite aus dem normalen Mass A (das enge Mass A − 2 ändert nur A)
    { L: u, winkel: 0, art: "abkanten" },
  ];
  const plan = grundriss(c.stuecke, [0, 0], { stoss: true, dachseite }), n = plan.length, basis = umschlag.titel || "Einlaufblech";
  // Querschnitte der Stücke: links = Stückanfang in Laufrichtung (Ebene z = Länge), rechts = Stückende (z = 0). An geraden Stössen (Überlappung) steckt ein Ende
  // (enges Mass A) ins Nachbarstück: enge Seite rechts (Montage von links) = Stückende, links = Stückanfang. Sonst gilt das normale Mass A (an Ecken, am freien Ende).
  const nestRechts = (i) => c.enge_seite === "rechts" && plan[i].ueberlappung > 0, nestLinks = (i) => c.enge_seite === "links" && i > 0 && plan[i - 1].ueberlappung > 0;
  const aL = (i) => (nestLinks(i) ? [c.stuecke[i].a_links_eng, c.stuecke[i].a_links] : [c.stuecke[i].a_links, c.stuecke[i].a_links]), aR = (i) => (nestRechts(i) ? [c.stuecke[i].a_rechts_eng, c.stuecke[i].a_rechts] : [c.stuecke[i].a_rechts, c.stuecke[i].a_rechts]);
  // Rückgabe: { zeilen (Querschnitt am breiten/Hauptende), steck } – steck.endZeilen = Querschnitt am anderen Ende (verjüngt/eng), laenge = Überlappung (0 = frei)
  const bauSektionen = (i) => {
    const sL = aL(i), sR = aR(i);
    if (Math.abs(sL[0] - sR[0]) < 1e-9 && Math.abs(sL[1] - sR[1]) < 1e-9) return { zeilen: zeilenFuer(...sL), steck: null };
    const engLinks = c.enge_seite === "links";   // Ende mit endZeilen: links (z = Länge, "start") oder rechts (z = 0, "ende")
    const seite = engLinks ? "start" : "ende", ue = engLinks ? (nestLinks(i) ? plan[i - 1].ueberlappung : 0) : (nestRechts(i) ? plan[i].ueberlappung : 0);
    const nb = engLinks ? c.stuecke[i - 1]?.a_rechts : c.stuecke[i + 1]?.a_links;   // breiter Querschnitt des Nachbarn an dieser Stelle
    return { zeilen: zeilenFuer(...(engLinks ? sR : sL)), steck: { seite, laenge: ue, endZeilen: zeilenFuer(...(engLinks ? sL : sR)), ...(ue > 0 && nb > 0 ? { nachbarZeilen: zeilenFuer(nb) } : {}) } };
  };
  // Lasche an jeder Gehrungsecke (Überlappung wie im Naht-Werkzeug, gekröpft, 15 mm, innen am Nachbarblech) am zuerst montierten Stück:
  // Montage von links = Stück vor der Ecke (Stückende), von rechts = Stück nach der Ecke (Stückanfang).
  const laschen = new Map(), LASCHE = 15;
  plan.forEach((s, i) => { if (s.eckeEnde && c.stuecke[i].gehrung_rechts && plan[i + 1]?.eckeStart) { if (c.montage === "links") laschen.set(i, { ...(laschen.get(i) || {}), start: true }); else laschen.set(i + 1, { ...(laschen.get(i + 1) || {}), ende: true }); } });
  // Endzugaben (Einstellung der App, meist 10 mm): Umschläge an beiden Blechflächen (Mass-A-Schenkel und Restschenkel) am freien Anfang des ersten und am freien Ende
  // des letzten Stücks. Mass-A-Schenkel: Umschlag zur Dachseite (hinten), Restschenkel: nach vorne (von der Dachseite weg) – wie die Umschläge des Profils selbst.
  // anfang = Stückanfang in Laufrichtung (Stirn S2), ende = Stückende (Stirn S1).
  const endumschlagVon = (i) => {
    const a = i === 0 ? c.endzugabe_anfang_mm : 0, e = i === n - 1 ? c.endzugabe_ende_mm : 0;
    return a > 0 || e > 0 ? { achse: 1, ...(a > 0 ? { anfang: a } : {}), ...(e > 0 ? { ende: e } : {}) } : null;
  };
  const teile = plan.map((s, i) => {
    const st = c.stuecke[i], gehr = {}, { zeilen, steck } = bauSektionen(i);
    // Gehrung rechts = Stückende in Laufrichtung (Ebene liegt dort: z = 0 → "start"); links = Stückanfang (z = Länge → "ende")
    for (const [flag, ecke, seite] of [[st.gehrung_rechts, s.eckeEnde, "start"], [st.gehrung_links, s.eckeStart, "ende"]]) {
      if (!flag) continue;
      if (!ecke) { warn.push(`Stück ${i + 1}: Gehrung ohne Ecke im Grundriss (Winkel 0°) – gerader Schnitt.`); continue; }
      gehr[seite] = { innen: ecke.typ === "innen" }; gehr.winkel = ecke.halb;
    }
    const gehrung = gehr.start || gehr.ende ? { achse: 1, winkel: gehr.winkel ?? 45, start: gehr.start ?? null, ende: gehr.ende ?? null, ...(laschen.get(i) ? { lasche: { ...laschen.get(i), laenge: LASCHE } } : {}) } : null;
    const art = (e) => (e ? (e.typ === "innen" ? "Innenecke" : "Aussenecke") : "");
    const notiz = gehrung ? `Gehrung ${gehrung.winkel}°: ${[st.gehrung_links && s.eckeStart ? "Anfang " + art(s.eckeStart) : "", st.gehrung_rechts && s.eckeEnde ? "Ende " + art(s.eckeEnde) : ""].filter(Boolean).join(", ")} (aus dem Grundriss der Massaufnahme).${gehrung?.lasche ? ` Lasche ${LASCHE} mm gekröpft am ${gehrung.lasche.start ? "Ende" : "Anfang"} (zuerst montiert, innen am Nachbarblech).` : ""}` : "";
    const mm = (v) => Math.round(v * 10) / 10, konischNotiz = steck ? `Konisch: Mass A ${mm(c.stuecke[i].a_links)} → ${mm(c.stuecke[i].a_rechts)} mm über die Länge${steck.laenge > 0 ? `; Stoss: enges Ende (Mass A ${mm(steck.endZeilen[1].L)}), nach innen versetzt, steckt auf ${steck.laenge} mm ins Nachbarstück` : ""}.` : "";
    const steckNotiz = konischNotiz;
    return {
      name: `${basis} ${i + 1}/${n} · ${s.laenge} mm`, blattname: `${basis} · ${s.laenge} mm${gehrung ? " · Gehrung" : ""}${steck?.laenge > 0 ? " · Steckende " + (steck.seite === "ende" ? "hinten" : "vorn") : ""}${c.konisch ? ` · konisch ${mm(c.stuecke[i].a_links)}→${mm(c.stuecke[i].a_rechts)}` : ""}`, komponente: `${basis} (Massaufnahme ${umschlag.quelle.id})`,
      start: -90, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, staerke: c.dicke_mm, notiz: [notiz, steckNotiz, endumschlagVon(i) ? `Endzugabe als Umschlag (${[endumschlagVon(i).anfang ? "Anfang " + endumschlagVon(i).anfang : "", endumschlagVon(i).ende ? "Ende " + endumschlagVon(i).ende : ""].filter(Boolean).join(", ")} mm) an beiden Blechflächen: Mass-A-Schenkel zur Dachseite, Restschenkel nach vorne.` : ""].filter(Boolean).join(" "),
      ebeneFrei: ebeneStueck(s), frei: { achse: 1 }, gehrung, steck,
      endumschlag: endumschlagVon(i),
      herkunft: { system: umschlag.quelle.system, messaufnahmeId: umschlag.quelle.id, projektId: umschlag.projekt.id, schema: umschlag.schema, version: umschlag.version,
        stand: umschlag.quelle.aktualisiert, art: umschlag.art, dachseite, schluessel: "#" + i, staerke: c.dicke_mm, start: -90, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge: s.laenge, stueck: 1, gehrung, steck, endumschlag: endumschlagVon(i) },
    };
  });
  return { ok: true, fehler: [], warnungen: warn.filter((w) => !/Gehrung: 45°-Schnitt|Stücke mit Gehrung/.test(w)), teile, plan };
}
