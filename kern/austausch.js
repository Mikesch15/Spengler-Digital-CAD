// Austauschformat App → CAD: «sdcad.massaufnahme» Version 1. Rein (kein DOM, kein Netz).
// Grundsätze: Originalmesswerte bleiben unverändert in `messwerte` (nie überschrieben), alle Zahlen sind
// Zahlen (nie Text) mit festen Einheiten (mm, Grad, m²), IDs sind die Datenbank-IDs, nicht die Auftragsnummer.
// Fehlerhafte Aufnahmen werden mit Befund (fehler/warnung) gemeldet, nie stillschweigend repariert.
export const SCHEMA = "sdcad.massaufnahme";
export const VERSION = 1;
export const EINHEITEN = Object.freeze({ laenge: "mm", winkel: "grad", flaeche: "m2" });

const zahl = (x) => (typeof x === "number" ? x : typeof x === "string" && /^-?\d+([.,]\d+)?$/.test(x.trim()) ? Number(x.trim().replace(",", ".")) : NaN);

// Produktarten, für die das CAD einen Generator hat bzw. haben wird. Alle anderen werden importiert, aber als «noch kein Generator» markiert.
export const GENERATOREN = Object.freeze({ freies_profil: { name: "Freies Profil", bereit: true }, einlaufblech_gerade: { name: "Einlaufblech gerade", bereit: true }, einlaufblech_konisch: { name: "Einlaufblech konisch", bereit: true }, mauerabdeckung: { name: "Mauerabdeckung", bereit: true } });

// Zeile der App-Tabelle `measurements` (+ optional Projekt) → Austausch-Umschlag. Unverändert bleibt `messwerte` (= data).
export function ausAppZeile(zeile, projekt = null, jetzt = new Date().toISOString()) {
  const z = zeile || {};
  return {
    schema: SCHEMA, version: VERSION, einheiten: EINHEITEN, erzeugt: jetzt,
    quelle: { system: "spengler-digital-app", tabelle: "measurements", id: z.id ?? null, aktualisiert: z.updated_at ?? null },
    projekt: { id: z.project_id ?? projekt?.id ?? null, auftragsnr: projekt?.order_no ?? null, name: projekt?.name ?? null },
    art: z.type ?? null,
    titel: z.title ?? "",
    material: { code: z.data?.material ?? null, staerke_mm: z.staerke_mm == null ? null : zahl(z.staerke_mm) },
    messwerte: z.data ?? {},          // Originalstand der App – nicht verändern
    anhaenge: Array.isArray(z.attachments) ? z.attachments.map((a) => ({ id: a.id ?? null, name: a.name ?? a.file_name ?? "", mime: a.mime ?? a.type ?? "", pfad: a.path ?? a.storage_path ?? null })) : [],
  };
}

// Freies Profil: Schenkel {laenge mm, winkel grad} + Länge je Segment → normierte CAD-Parameter (getrennt von den Messwerten).
function freiesProfil(u, f, w) {
  const m = u.messwerte, sch = m.schenkel;
  if (!Array.isArray(sch) || sch.length < 2) { f.push("Profil braucht mindestens 2 Schenkel."); return null; }
  const s = sch.map((x, i) => {
    const l = zahl(x?.laenge), a = zahl(x?.winkel ?? 0);
    if (!(l > 0) || l > 5000) f.push(`Schenkel ${i + 1}: Länge ${x?.laenge} mm ist nicht plausibel (0 < L ≤ 5000).`);
    if (!Number.isFinite(a) || Math.abs(a) > 360) f.push(`Schenkel ${i + 1}: Winkel ${x?.winkel}° ist nicht plausibel.`);
    return { laenge_mm: l, winkel_grad: a };
  });
  if (s[0].winkel_grad !== 0) w.push("Schenkel 1 hat einen Winkel – er dreht das ganze Profil (meist ist 0° gemeint). Übernommen als Startwinkel, wie in der App-Zeichnung.");
  const t = u.material.staerke_mm;
  if (t == null || !(t >= 0.2 && t <= 5)) f.push(`Blechstärke ${t ?? "fehlt"} mm fehlt oder ist nicht plausibel (0.2–5 mm).`);
  const segs = Array.isArray(m.segmente) ? m.segmente.map((x) => zahl(x?.laenge)).filter((x) => x > 0) : [];
  if (!segs.length) w.push("Keine Länge angegeben – Länge muss im CAD eingegeben werden.");
  if (segs.some((x) => x > 100000)) f.push("Segmentlänge über 100 m ist nicht plausibel.");
  return { schenkel: s, dicke_mm: t, laengen_mm: segs, stueck: segs.length || 1 };
}

// Einlaufblech gerade: Profil = Umschlag unten · Mass A · Biegung (180° − Winkel) · Restbreite · Umschlag oben.
// Die App speichert die Umschläge NICHT (Firmeneinstellung), nur Abwicklung, Mass A und Restbreite → Umschlag gesamt = Abwicklung − Mass A − Restbreite,
// hier zu gleichen Teilen auf oben/unten verteilt (Annahme, als Warnung gemeldet).
function einlaufblech(u, f, w) {
  const m = u.messwerte, A = zahl(m.massA), wi = zahl(m.winkel), ab = zahl(m.abwicklung), rb = zahl(m.restBreite);
  if (!(A > 0)) f.push("Mass A fehlt oder ist nicht grösser als 0.");
  if (!(wi > 0 && wi < 180)) f.push(`Winkel ${m.winkel ?? "fehlt"}° ist nicht plausibel (nur zwischen 0° und 180°).`);
  if (!(ab > 0)) f.push("Abwicklung fehlt.");
  if (!(rb >= 0)) f.push("Restbreite fehlt oder ist negativ (Mass A und Umschläge sind grösser als die Abwicklung).");
  const um = ab - A - rb;
  if (Number.isFinite(um) && um < 0) f.push(`Mass A (${A}) + Restbreite (${rb}) sind grösser als die Abwicklung (${ab}).`);
  if (Number.isFinite(um) && um > 100) f.push(`Umschlag gesamt ${um} mm ist nicht plausibel.`);
  if (rb === 0) w.push("Restbreite ist 0 mm – für die Dachschräge bleibt nichts übrig.");
  const t = u.material.staerke_mm;
  if (t == null || !(t >= 0.2 && t <= 5)) f.push(`Blechstärke ${t ?? "fehlt"} mm fehlt oder ist nicht plausibel (0.2–5 mm).`);
  const aEng = zahl(m.massAEng) > 0 ? zahl(m.massAEng) : Math.max(0, A - 2);
  const st = Array.isArray(m.pieces) ? m.pieces.map((x, i) => {
    const l = zahl(x?.laenge);
    if (!(l > 0) || l > 20000) f.push(`Stück ${i + 1}: Länge ${x?.laenge} mm ist nicht plausibel.`);
    const wk = zahl(x?.winkel ?? 0) || 0; if (Math.abs(wk) >= 180) f.push(`Stück ${i + 1}: Eckwinkel ${wk}° ist nicht möglich (nur −180° … 180°, ohne die Grenzen).`);
    return { laenge_mm: l, stoss_mm: zahl(x?.stossStoss) || 0, winkel_grad: wk, gehrung_links: !!x?.gehrungLinks, gehrung_rechts: !!x?.gehrungRechts, a_links: A, a_rechts: A, a_links_eng: aEng, a_rechts_eng: aEng, ez_start: Math.max(0, zahl(x?.endzugabeStart) || 0), ez_ende: Math.max(0, zahl(x?.endzugabeEnd) || 0) };
  }) : [];
  if (!st.length) f.push("Keine Stücke erfasst.");
  if (st.some((x) => x.gehrung_links || x.gehrung_rechts)) w.push("Stücke mit Gehrung: Schnitt durch die Ecklinie (Mass A), Innen-/Aussenecke aus dem Grundriss der Aufnahme.");
  if (um >= 0 && um <= 100) w.push(`Umschlag oben/unten ist in der Aufnahme nicht gespeichert – je ${Math.round(um * 5) / 10} mm angenommen (Summe ${um} mm aus Abwicklung − Mass A − Restbreite).`);
  if (f.length) return null;
  const ezS = Math.max(0, ...st.map((x) => x.ez_start)), ezE = Math.max(0, ...st.map((x) => x.ez_ende));
  return { endzugabe_anfang_mm: ezS, endzugabe_ende_mm: ezE, schenkel: [], dicke_mm: t, mass_a_mm: A, mass_a_eng_mm: zahl(m.massAEng) > 0 ? zahl(m.massAEng) : Math.max(0, A - 2), enge_seite: m.engeSeite === "links" ? "links" : "rechts", montage: m.montage === "rechts" ? "rechts" : "links", winkel_grad: wi, rest_mm: rb, abwicklung_mm: ab, umschlag_mm: um / 2, stuecke: st, laengen_mm: [...new Set(st.map((x) => x.laenge_mm))], stueck: st.length };
}

// Einlaufblech konisch: je Stück Mass A links/rechts (verläuft linear über die Länge), Dachneigung = Winkel zwischen den Schenkeln, Abwicklung = Streifenbreite.
// Rest = Abwicklung − Mass A − Umschläge (die Aufnahme speichert die Umschläge nur teilweise in `_einst`; sonst 12 mm oben/unten wie die App-Vorgabe).
function einlaufblechKonisch(u, f, w) {
  const m = u.messwerte, wi = zahl(m.dachneigung), ab = zahl(m.abwicklung), ein = m._einst || {};
  const uo = zahl(ein.umschlag_oben), uu = zahl(ein.umschlag_unten), umschlag = Number.isFinite(uo) && Number.isFinite(uu) ? (uo + uu) / 2 : 12;
  if (!(wi > 0 && wi < 180)) f.push(`Dachneigung ${m.dachneigung ?? "fehlt"}° ist nicht plausibel (nur zwischen 0° und 180°).`);
  if (!(ab > 0)) f.push("Abwicklung fehlt.");
  const t = u.material.staerke_mm;
  if (t == null || !(t >= 0.2 && t <= 5)) f.push(`Blechstärke ${t ?? "fehlt"} mm fehlt oder ist nicht plausibel (0.2–5 mm).`);
  if (!(Number.isFinite(uo) && Number.isFinite(uu))) w.push("Umschlag oben/unten ist in der Aufnahme nicht gespeichert – je 12 mm angenommen (Vorgabe der App).");
  const rest = (a) => ab - a - 2 * umschlag;
  const st = Array.isArray(m.pieces) ? m.pieces.map((x, i) => {
    const l = zahl(x?.laenge), wk = zahl(x?.winkel ?? 0) || 0, aL = zahl(x?.massLinks), aR = zahl(x?.massRechts), eL = zahl(x?.massLinksEng) > 0 ? zahl(x?.massLinksEng) : Math.max(0, aL - 2), eR = zahl(x?.massRechtsEng) > 0 ? zahl(x?.massRechtsEng) : Math.max(0, aR - 2);
    if (!(l > 0) || l > 20000) f.push(`Stück ${i + 1}: Länge ${x?.laenge} mm ist nicht plausibel.`);
    if (Math.abs(wk) >= 180) f.push(`Stück ${i + 1}: Eckwinkel ${wk}° ist nicht möglich (nur −180° … 180°, ohne die Grenzen).`);
    for (const [n, a] of [["links", aL], ["rechts", aR], ["links (eng)", eL], ["rechts (eng)", eR]]) {
      if (!(a > 0)) f.push(`Stück ${i + 1}: Mass A ${n} fehlt oder ist nicht grösser als 0.`);
      else if (!(rest(a) > 0)) f.push(`Stück ${i + 1}: Mass A ${n} (${a}) + Umschläge sind nicht kleiner als die Abwicklung (${ab}).`);
    }
    return { laenge_mm: l, stoss_mm: zahl(x?.stossStoss) || 0, winkel_grad: wk, gehrung_links: !!x?.gehrungLinks, gehrung_rechts: !!x?.gehrungRechts, a_links: aL, a_rechts: aR, a_links_eng: eL, a_rechts_eng: eR, ez_start: Math.max(0, zahl(x?.endzugabeStart) || 0), ez_ende: Math.max(0, zahl(x?.endzugabeEnd) || 0) };
  }) : [];
  if (!st.length) f.push("Keine Stücke erfasst.");
  st.forEach((x, i) => { const n = st[i + 1]; if (n && x.winkel_grad === 0 && !x.gehrung_rechts && Math.abs(x.a_rechts - n.a_links) > 0.5) w.push(`Stück ${i + 1}/${i + 2}: Mass A rechts (${x.a_rechts}) ≠ Mass A links des Folgestücks (${n.a_links}) – am Stoss entsteht eine Stufe.`); });
  if (st.some((x) => x.gehrung_links || x.gehrung_rechts)) w.push("Stücke mit Gehrung: Schnitt durch die Ecklinie, Innen-/Aussenecke aus dem Grundriss und der gewählten Dachseite.");
  if (f.length) return null;
  const ezS = Math.max(0, ...st.map((x) => x.ez_start)), ezE = Math.max(0, ...st.map((x) => x.ez_ende));
  return { endzugabe_anfang_mm: ezS, endzugabe_ende_mm: ezE, schenkel: [], dicke_mm: t, winkel_grad: wi, abwicklung_mm: ab, umschlag_mm: umschlag, stuecke: st, laengen_mm: [...new Set(st.map((x) => x.laenge_mm))], stueck: st.length, enge_seite: m.engeSeite === "links" ? "links" : "rechts", montage: m.montage === "rechts" ? "rechts" : "links", konisch: true, mass_a_mm: st[0].a_links, mass_a_eng_mm: st[0].a_links_eng };
}

// Mauerabdeckung: Profil (Deckfläche mit Gefälle, zwei Schenkel mit Umschlag und Saum) + Verlauf aus Segmenten (Länge, Eckwinkel nach dem Segment).
// Die App speichert die Stückliste nicht: Stücke = Segmente, an den Schiebern (Position ab Start über den ganzen Verlauf) getrennt. Eckwinkel ≠ 0 → Gehrung.
// Zugaben für Boden, Schieber und Gehrung werden hier nicht gerechnet (Zuschnittsmass der App).
function mauerabdeckung(u, f, w) {
  const m = u.messwerte, p = m.profil || {}, num = (x, d = 0) => { const v = zahl(x); return Number.isFinite(v) ? v : d; };
  const gef = num(p.gef), pr = { breite: num(p.breite), hL: num(p.hL), hR: num(p.hR), umL: num(p.umL), umR: num(p.umR), saum: num(p.saum), gef, wL: num(p.wL, 90 + gef), wR: num(p.wR, 90 - gef) };
  if (!(pr.breite > 0)) f.push("Profil: die Gesamtbreite fehlt oder ist nicht grösser als 0.");
  if (!(pr.hL > 0) || !(pr.hR > 0)) f.push("Profil: die Schenkelhöhen (links/rechts) fehlen oder sind nicht grösser als 0.");
  for (const k of ["umL", "umR", "saum"]) if (pr[k] < 0) f.push(`Profil: ${k} ist negativ.`);
  if (Math.abs(gef) > 45) f.push(`Gefälle ${gef}° ist nicht plausibel.`);
  for (const k of ["wL", "wR"]) if (!(pr[k] > 0 && pr[k] < 180)) f.push(`Profil: Biegewinkel ${k} (${pr[k]}°) ist nicht plausibel (0°–180°).`);
  if (Math.max(pr.breite, pr.hL, pr.hR) > 5000) f.push("Profilmasse über 5 m sind nicht plausibel.");
  const t = u.material.staerke_mm;
  if (t == null || !(t >= 0.2 && t <= 5)) f.push(`Blechstärke ${t ?? "fehlt"} mm fehlt oder ist nicht plausibel (0.2–5 mm).`);
  const seg = Array.isArray(m.segments) ? m.segments.map((x, i) => {
    const l = zahl(x?.laenge), wk = zahl(x?.winkel ?? 0) || 0;
    if (!(l > 0) || l > 100000) f.push(`Segment ${i + 1}: Länge ${x?.laenge} mm ist nicht plausibel.`);
    if (Math.abs(wk) >= 180) f.push(`Segment ${i + 1}: Eckwinkel ${wk}° ist nicht möglich (nur −180° … 180°, ohne die Grenzen).`);
    return { laenge_mm: l, winkel_grad: wk };
  }) : [];
  if (!seg.length) f.push("Keine Segmente erfasst.");
  if (f.length) return null;
  const geschlossen = !!m.geschlossen, n = seg.length, total = seg.reduce((a, s) => a + s.laenge_mm, 0);
  // Schnittstellen: Segmentgrenzen (mit Eckwinkel) + Schieber (gerader Stoss, ohne Geometrie)
  const grenzen = [0]; let acc = 0;
  seg.forEach((s) => { acc += s.laenge_mm; grenzen.push(acc); });
  const ecke = (i) => (i < n - 1 || geschlossen ? seg[i].winkel_grad : 0);   // Eckwinkel an der Grenze nach Segment i
  const sch = (Array.isArray(m.schieber) ? m.schieber : []).map((x) => zahl(x?.posAbStart)).filter((x) => x > 0.5 && x < total - 0.5);
  const pos = [...new Set([...grenzen.slice(1, -1), ...sch].map((x) => Math.round(x * 100) / 100))].sort((a, b) => a - b);
  const eckeBei = (p) => { const i = grenzen.findIndex((g) => Math.abs(g - p) < 0.01); return i >= 1 && i < n ? ecke(i - 1) : 0; };
  const punkte = [0, ...pos, total], st = [];
  for (let i = 0; i < punkte.length - 1; i++) {
    const wk = i < punkte.length - 2 ? eckeBei(punkte[i + 1]) : (geschlossen ? ecke(n - 1) : 0);
    const wkVor = i > 0 ? eckeBei(punkte[i]) : (geschlossen ? ecke(n - 1) : 0);
    st.push({ laenge_mm: Math.round((punkte[i + 1] - punkte[i]) * 100) / 100, stoss_mm: 0, winkel_grad: wk, gehrung_links: wkVor !== 0, gehrung_rechts: wk !== 0 });
  }
  if (st.some((x) => x.gehrung_links || x.gehrung_rechts)) w.push("Gehrungen: senkrechter Schnitt durch die Ecke, Innen-/Aussenecke aus dem Grundriss. Zugaben der App (Boden, Schieber, Gehrung) sind nicht eingerechnet.");
  if (sch.length) w.push("Schieber: gerader Stoss ohne eigene Geometrie (Stücke stossen stumpf).");
  if (m.segments.some((x) => x?.bodenLinks || x?.bodenRechts)) w.push("Boden am Anfang/Ende wird im CAD noch nicht gebaut.");
  return { schenkel: [], dicke_mm: t, profil: pr, stuecke: st, laengen_mm: [...new Set(st.map((x) => x.laenge_mm))], stueck: st.length, geschlossen, abwicklung_mm: pr.saum * 2 + pr.umL + pr.umR + pr.hL + pr.hR + pr.breite };
}

// Prüft einen Umschlag. Ergebnis: { ok, fehler[], warnungen[], cad } – cad nur wenn ok. Nie werfen.
export function pruefe(u) {
  const f = [], w = [];
  if (!u || typeof u !== "object") return { ok: false, fehler: ["Kein gültiger Datensatz."], warnungen: [], cad: null };
  if (u.schema !== SCHEMA) f.push(`Unbekanntes Format «${u.schema}».`);
  if (u.version !== VERSION) f.push(u.version > VERSION ? `Format Version ${u.version} ist neuer als dieses CAD (${VERSION}) – CAD aktualisieren.` : `Format Version ${u.version} wird nicht unterstützt.`);
  if (u.quelle?.id == null) f.push("Messaufnahme-ID fehlt.");
  if (u.projekt?.id == null) f.push("Projekt-ID fehlt.");
  if (!u.art) f.push("Produktart fehlt.");
  if (!u.messwerte || typeof u.messwerte !== "object") f.push("Messwerte fehlen.");
  let cad = null;
  if (!f.length) {
    const g = GENERATOREN[u.art];
    if (!g) w.push(`Für «${u.art}» gibt es noch keinen Generator – die Aufnahme wird nur angezeigt.`);
    else if (u.art === "freies_profil") cad = freiesProfil(u, f, w);
    else if (u.art === "einlaufblech_gerade") cad = einlaufblech(u, f, w);
    else if (u.art === "einlaufblech_konisch") cad = einlaufblechKonisch(u, f, w);
    else if (u.art === "mauerabdeckung") cad = mauerabdeckung(u, f, w);
  }
  return { ok: f.length === 0, fehler: f, warnungen: w, cad: f.length ? null : cad };
}

// Kurzstatus für die Importliste.
export function status(u) {
  const p = pruefe(u);
  return { ...p, stufe: !p.ok ? "fehler" : !p.cad ? "ohneGenerator" : p.warnungen.length ? "warnung" : "bereit" };
}
