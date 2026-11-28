// Produktgenerator «Freies Profil»: Import-Umschlag (kern/austausch.js) → Profil-Features für das CAD.
// Ein Feature je verschiedene Länge (Stück = Anzahl gleicher Segmente). Die Herkunft bleibt am Feature (`herkunft`),
// die Originalschenkel werden darin eingefroren, damit spätere CAD-Änderungen erkennbar sind (Messwert ≠ CAD-Parameter).
import { pruefe } from "../austausch.js";

export function erzeuge(umschlag) {
  const p = pruefe(umschlag);
  if (!p.ok || !p.cad) return { ok: false, fehler: p.ok ? ["Kein Generator für diese Art."] : p.fehler, warnungen: p.warnungen, teile: [] };
  // Richtung wie in der App-Zeichnung: dort zählt der Winkel im Uhrzeigersinn (Bildschirm, y nach unten), im CAD gegen den Uhrzeigersinn
  // → alle Winkel mit umgekehrtem Vorzeichen; Winkel des 1. Schenkels = Startrichtung (0° = waagerecht nach rechts), wie in der App.
  const c = p.cad, sch = c.schenkel, start = sch[0].winkel_grad ? -sch[0].winkel_grad : 0;
  // Aufeinanderfolgende Umschläge (Doppelfalz): in der App legen sich die Lagen alle zur selben Seite (S-Falz). Im CAD faltet ein zweiter Umschlag
  // mit gleichem Vorzeichen auf die erste Lage zurück (Körper ungültig) → ab dem zweiten Umschlag einer Folge wechselt das Vorzeichen.
  let folge = 0;
  const zeilen = sch.map((x, i) => {
    const aw = i < sch.length - 1 ? sch[i + 1].winkel_grad : 0, hem = Math.abs(aw) === 180;
    folge = hem ? folge + 1 : 0;
    const w = hem ? (folge % 2 === 0 ? -aw : aw) : (-aw || 0);
    return { L: x.laenge_mm, winkel: w, art: hem ? "umschlag" : "abkanten" };
  });  const gruppen = new Map();
  for (const l of c.laengen_mm.length ? c.laengen_mm : [null]) gruppen.set(l, (gruppen.get(l) || 0) + 1);
  const basis = umschlag.titel || "Freies Profil";
  const teile = [...gruppen].map(([laenge, stueck], i, a) => ({
    name: a.length > 1 ? `${basis} ${laenge ?? "?"} mm` : basis,
    start, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge, stueck, staerke: c.dicke_mm,
    herkunft: { system: umschlag.quelle.system, messaufnahmeId: umschlag.quelle.id, projektId: umschlag.projekt.id, schema: umschlag.schema, version: umschlag.version,
      stand: umschlag.quelle.aktualisiert, staerke: c.dicke_mm, start, zeilen: JSON.parse(JSON.stringify(zeilen)), laenge, stueck },
  }));
  return { ok: true, fehler: [], warnungen: p.warnungen, teile };
}

// Weicht das Bauteil von der Messung ab? → Liste der Änderungen (leer = identisch)
export function abweichungen(f, dicke = null) {
  const h = f?.herkunft; if (!h) return [];
  const d = [];
  if ((f.zeilen || []).length !== h.zeilen.length) d.push("Anzahl Schenkel");
  else f.zeilen.forEach((z, i) => { const o = h.zeilen[i];
    if (z.L !== o.L) d.push(`Schenkel ${i + 1}: ${o.L} → ${z.L} mm`);
    if ((z.winkel || 0) !== (o.winkel || 0)) d.push(`Winkel ${i + 1}: ${o.winkel}° → ${z.winkel}°`); });
  if (h.start != null && (f.start || 0) !== (h.start || 0)) d.push(`Startwinkel: ${h.start}° → ${f.start || 0}°`);
  if (h.laenge != null && f.laenge !== h.laenge) d.push(`Länge: ${h.laenge} → ${f.laenge} mm`);
  if (dicke != null && h.staerke != null && Math.abs(dicke - h.staerke) > 1e-9) d.push(`Blechstärke: ${h.staerke} → ${dicke} mm`);
  return d;
}

