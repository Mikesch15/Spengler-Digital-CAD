// Spengler Digital CAD – Kern: Flansch, Umschlag und Kantenbausteine an den Stirnkanten (Anfang/Ende der Länge) eines Blechprofils.
// Das Profil ist ein Querschnitt, der über die Länge gezogen wird; seine Stirnkanten bestehen aus einem Stück je geradem Schenkel.
// An jedem Schenkel kann am Anfang (S1) und/oder Ende (S2) der Länge eine Lasche (Flansch, Umschlag, Baustein) angekantet werden.
// Die Lasche setzt die Blechebene des Schenkels über die Stirnkante hinaus fort und kantet dort ab (Biegung am Schenkelende, Ausklinkung an den Ecken
// ergibt sich aus der Schenkellänge ohne Biegezone).
import { berechne, kontur } from "./geometrie.js";
import { erweiterungsOps } from "./profile.js";

const hyp = Math.hypot;

// Gerade Schenkel des Profils mit ihrer Lage in der Abwicklung (s0…s1 von Kante A aus) und im Querschnitt (p1 → p2)
export function schenkelBereiche(res) {
  const out = []; let pos = 0, j = 0, vorher = null; // vorher: Biegung unmittelbar vor dem nächsten Schenkel (nur wenn davor ein Schenkel liegt)
  let letzter = null;
  for (const el of res.pfad) {
    if (el.typ === "linie") {
      const l = hyp(el.p2[0] - el.p1[0], el.p2[1] - el.p1[1]), b = { nr: out.length + 1, s0: pos, s1: pos + l, laenge: l, p1: el.p1, p2: el.p2, vor: letzter && vorher ? vorher : null, nach: null };
      if (letzter && vorher) letzter.nach = vorher;
      out.push(b); letzter = b; vorher = null; pos += l;
    } else { const bg = res.biegungen[j++]; pos = bg?.bis ?? pos; vorher = vorher ? null : bg ? { winkel: bg.winkel, rm: el.rm ?? 0, g: (bg.bis - bg.von) || 0 } : null; if (!letzter) vorher = null; }
  }
  return out;
}

// Gehrung: Stossen die Laschen zweier benachbarter Schenkel (gleiche Stirnseite) an einer Biegung zusammen, werden sie in der Winkelhalbierenden
// geschnitten (Ebene parallel zur Länge). Aussen wird verlängert (höchstens halbe Biegezone, damit die Abwicklung nicht überlappt), innen zurückgenommen.
// Rückgabe: Verschiebung der Laschenkante in Schenkelrichtung über den Schenkelpunkt hinaus (+ = länger) bei Abkanthöhe v (links der Schenkelrichtung positiv)
export function gehrungVersatz(b, v) {
  if (!b || !b.winkel) return 0;
  const w = b.winkel * Math.PI / 180, vs = Math.sign(w) * v, k = Math.tan(Math.min(Math.abs(w), 2.6) / 2), halb = (b.g || 0) / 2;
  // Schnittebene: Gerade in v (x = (rm − v)·tan(β/2)). Die Begrenzung der Verlängerung wirkt als Verschiebung der ganzen Ebene (bei v = 0), nie je Punkt –
  // so bleibt die Schnittfläche über die Blechstärke eben und die Stärke wird nicht schräg angeschnitten.
  const versch = Math.max(0, b.rm * k - halb);
  return Math.min((b.rm - vs) * k - versch, halb);
}
// Abkanthöhe v der Lasche an der abgewickelten Stelle pos (0 = Stirnkante)
export function laschenHoehe(l, pos) {
  let ang = 0, v = 0, p = 0; const bs = [...l.biegungen].sort((a, c) => a.pos - c.pos);
  for (const b of bs) { if (pos <= b.pos) break; v += (b.pos - p) * Math.sin(ang); p = b.pos; ang += b.winkel * Math.PI / 180; }
  return v + (pos - p) * Math.sin(ang);
}
// Kantenpunkte der Lasche im Querschnitt-Sinn: Versatz am Anfang/Ende des Schenkels bei Höhe v
export const laschenStart = (l, v) => -gehrungVersatz(l.gehrungStart, v);
export const laschenEnde = (l, v) => gehrungVersatz(l.gehrungEnde, v);

const verschiebe = (el, dx, dy) => ({ ...el, ...(el.p1 ? { p1: [el.p1[0] + dx, el.p1[1] + dy] } : {}), ...(el.p2 ? { p2: [el.p2[0] + dx, el.p2[1] + dy] } : {}), ...(el.pm ? { pm: [el.pm[0] + dx, el.pm[1] + dy] } : {}), ...(el.zentrum ? { zentrum: [el.zentrum[0] + dx, el.zentrum[1] + dy] } : {}) });

// extras: [{ ende: "S1" | "S2", schenkel: 0 (alle) | Nr., zeilen }] → Laschen: { ende, schenkel, s0, s1, p1, p2, laenge, biegungen: [{ pos, winkel }], ring }
// ring = Querschnitt der Lasche in (u, v): u = Fortsetzung der Blechebene über die Stirnkante, v = Abkantrichtung (positiver Winkel kantet nach v+, links der Schenkelrichtung)
export function stirnLaschen(res, extras, m) {
  const bereiche = schenkelBereiche(res), laschen = [], fehler = [];
  for (const x of extras || []) {
    const z = x.zeilen; if (!z || z.length < 2) continue;
    let r2;
    try { r2 = berechne(0, [{ typ: "schenkel", L: 1000 }, ...erweiterungsOps(z, m)], m.t, m.ri, m.k); } catch (e) { fehler.push(e.message); continue; }
    const erst = r2.pfad[0], ol = hyp(erst.p2[0] - erst.p1[0], erst.p2[1] - erst.p1[1]), [ox, oy] = erst.p2;
    const pfad = r2.pfad.slice(1).map((el) => verschiebe(el, -ox, -oy));
    const ring = kontur(pfad, m.t, 3), laenge = r2.zuschnitt - ol, biegungen = r2.biegungen.map((b) => ({ pos: b.pos - ol, winkel: b.winkel }));
    const wahl = x.schenkel > 0 ? bereiche.filter((b) => b.nr === x.schenkel) : bereiche;
    if (!wahl.length) fehler.push(`Schenkel ${x.schenkel} gibt es nicht (gerade Schenkel: 1–${bereiche.length})`);
    const bgn = pfad.find((e) => e.typ === "bogen"), lin = pfad.filter((e) => e.typ === "linie"), einzel = biegungen.length === 1 && bgn ? { rm: bgn.rm, winkel: bgn.winkel, gerade: lin[0] ? hyp(lin[0].p2[0] - lin[0].p1[0], lin[0].p2[1] - lin[0].p1[1]) : 0 } : null; // einfache Lasche (eine Biegung) – Voraussetzung für die Quetschfalte
    for (const b of wahl) laschen.push({ mitUmschlag: !!x.mitUmschlag, hNenn: +x.hNenn || 0, ende: x.ende, schenkel: b.nr, s0: b.s0, s1: b.s1, p1: b.p1, p2: b.p2, laenge, biegungen, ring, pfad, einzel, b });
  }
  const bereichNr = (nr) => { const q = bereiche.find((c) => c.nr === nr); return q ? { p1: q.p1, p2: q.p2, laenge: q.laenge } : null; };
  for (const l of laschen) { // Gehrung nur, wenn der Nachbarschenkel an derselben Stirnseite auch eine Lasche hat
    const hat = (nr) => laschen.some((q) => q.ende === l.ende && q.schenkel === nr);
    // Endzugabe am Umschlag des Profils (180°-Biegung): Gehrung 45° wie ein Bilderrahmen – die Endzugabe endet schräg, der Umschlag des Profils wird am Ende schräg angeschnitten (keine zweite Lasche)
    const umschlag = (bg) => l.mitUmschlag && bg && Math.abs(bg.winkel) >= 170;
    const mStart = umschlag(l.b.vor) && !hat(l.schenkel - 1), mEnde = umschlag(l.b.nach) && !hat(l.schenkel + 1);
    const mitre = (bg, nb) => { const g = bg.g || 0; return { g, nb, tiefe: l.hNenn || 10, W: g / 2 + (nb?.laenge || 12) }; };   // W = Abstand von der Faltachse des Umschlags bis zu dessen freier Kante
    l.mitreStart = mStart ? mitre(l.b.vor, bereichNr(l.schenkel - 1)) : null; l.mitreEnde = mEnde ? mitre(l.b.nach, bereichNr(l.schenkel + 1)) : null;
    l.gehrungStart = !mStart && l.b.vor && hat(l.schenkel - 1) ? l.b.vor : null; l.gehrungEnde = !mEnde && l.b.nach && hat(l.schenkel + 1) ? l.b.nach : null; l.vor = l.b.vor; l.nach = l.b.nach; delete l.b;
  }
  return { laschen, fehler };
}

// Umriss der Abwicklung mit Laschen: Rechteck W × H, Laschen von S1 unten (y < 0), von S2 oben (y > H); Gehrungen als schräge Seitenkanten.
// Quetschfalte (l.quetsch aus kern/stirnquetsch.js): an der Ecke Lasche/Wand ersetzt die Folge Spitze Lasche – Seitenkante – Falte – Seitenkante – Spitze Wand die Rechteckecke.
const stuetz = (l) => [0, ...l.biegungen.map((b) => b.pos).filter((p) => p > 0 && p < l.laenge), l.laenge];
const gleichP = (a, b) => hyp(a[0] - b[0], a[1] - b[1]) < 1e-9;
function quetschFolge(q) { const f = q.flach, z = f.z; return [f.P2, ...(gleichP(f.P2s, f.P2) ? [] : [f.P2s]), f.C, ...(gleichP(f.P1s, f.P1) ? [] : [f.P1s]), f.P1]; }
const qSeite = (l, seite) => (l.quetschListe || []).find((q) => q.seite === seite);
// Gehrung 45° (Endzugabe am Umschlag des Profils): linke/rechte Kante der Lasche bei der abgewickelten Stelle p (0 = Stirnkante) und Eckpunkte der Kerbe im Umschlag-Schenkel
// Die Gehrungslinie läuft gerade von der Aussenecke (Faltachse am Stirnrand) zur Innenecke (freie Kante des Umschlags / freie Kante der Endzugabe): ohne Absatz
const mitreLinks = (l, p) => (l.mitreStart ? Math.max(l.s0, l.s0 - l.mitreStart.g / 2 + Math.min(p, l.laenge) * (l.mitreStart.W / l.laenge)) : null);
const mitreRechts = (l, p) => (l.mitreEnde ? Math.min(l.s1, l.s1 + l.mitreEnde.g / 2 - Math.min(p, l.laenge) * (l.mitreEnde.W / l.laenge)) : null);
export function abwicklungUmriss(W, H, laschen) {
  const hat = (ende, seite) => laschen.some((l) => l.ende === ende && qSeite(l, seite));
  const kante = (l, P) => { const ps = new Set(P.map((q) => q[0])); const extra = []; if (l.mitreStart && l.mitreStart.g / 2 > 0 && l.mitreStart.g / 2 < l.laenge) extra.push(l.mitreStart.g / 2); if (l.mitreEnde && l.mitreEnde.g / 2 > 0 && l.mitreEnde.g / 2 < l.laenge) extra.push(l.mitreEnde.g / 2); for (const e of extra) if (!ps.has(e)) P.push([e, laschenHoehe(l, e)]); P.sort((a, c) => a[0] - c[0]); return P; };
  // Kerben im Umschlag-Schenkel (Ecke der Abwicklung): Diagonale von der Ecke (Faltachse am Stirnrand) unter 45° nach innen bis zur Tiefe N
  const yIn = (ende, d) => (ende === "S1" ? d : H - d);
  const kerbeLinks = (ende, l) => { const sa = l.s0 - l.mitreStart.g / 2, N = l.laenge; return [[Math.max(0, sa - l.mitreStart.W), yIn(ende, N)], [sa, yIn(ende, 0)]]; };
  const kerbeRechts = (ende, l) => { const sa = l.s1 + l.mitreEnde.g / 2, N = l.laenge; return [[sa, yIn(ende, 0)], [Math.min(W, sa + l.mitreEnde.W), yIn(ende, N)]]; };
  const links = (ende) => laschen.filter((q) => q.ende === ende).sort((a, b) => a.s0 - b.s0)[0], rechts = (ende) => laschen.filter((q) => q.ende === ende).sort((a, b) => b.s0 - a.s0)[0];
  const u = hat("S1", "vor") ? [] : links("S1")?.mitreStart ? kerbeLinks("S1", links("S1")) : [[0, 0]], o = [];
  for (const l of laschen.filter((q) => q.ende === "S1").sort((a, b) => a.s0 - b.s0)) {
    const P = kante(l, stuetz(l).map((p) => [p, laschenHoehe(l, p)])), qv = qSeite(l, "vor"), qn = qSeite(l, "nach");
    if (qv) u.push(...quetschFolge(qv)); else for (const [p, v] of P) u.push([l.mitreStart ? mitreLinks(l, p) : l.s0 + laschenStart(l, v), -p]);
    if (qn) u.push(...quetschFolge(qn)); else for (const [p, v] of [...P].reverse()) u.push([l.mitreEnde ? mitreRechts(l, p) : l.s1 + laschenEnde(l, v), -p]);
  }
  if (!hat("S1", "nach")) u.push(...(rechts("S1")?.mitreEnde ? kerbeRechts("S1", rechts("S1")) : [[W, 0]]));
  if (!hat("S2", "nach")) u.push(...(rechts("S2")?.mitreEnde ? kerbeRechts("S2", rechts("S2")).reverse() : [[W, H]]));
  for (const l of laschen.filter((q) => q.ende === "S2").sort((a, b) => b.s0 - a.s0)) {
    const P = kante(l, stuetz(l).map((p) => [p, laschenHoehe(l, p)])), qv = qSeite(l, "vor"), qn = qSeite(l, "nach");
    if (qn) o.push(...quetschFolge(qn)); else for (const [p, v] of P) o.push([l.mitreEnde ? mitreRechts(l, p) : l.s1 + laschenEnde(l, v), H + p]);
    if (qv) o.push(...quetschFolge(qv)); else for (const [p, v] of [...P].reverse()) o.push([l.mitreStart ? mitreLinks(l, p) : l.s0 + laschenStart(l, v), H + p]);
  }
  if (!hat("S2", "vor")) o.push(...(links("S2")?.mitreStart ? kerbeLinks("S2", links("S2")).reverse() : [[0, H]]));
  const pts = [...u, ...o].filter((p, i, a) => !i || hyp(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-9);
  return pts;
}

// Biegelinien der Laschen in der Abwicklung: [{ a: [x, y], b: [x, y] }]
export function laschenBiegelinien(H, laschen) {
  const l = [];
  for (const q of laschen) {
    const sg = q.ende === "S1" ? -1 : 1, y0 = q.ende === "S1" ? 0 : H;
    l.push({ a: [q.s0, y0], b: [q.s1, y0] });
    for (const b of q.biegungen) {
      const v = laschenHoehe(q, b.pos), a = [q.mitreStart ? mitreLinks(q, b.pos) : q.s0 + laschenStart(q, v), y0 + sg * b.pos], c = [q.mitreEnde ? mitreRechts(q, b.pos) : q.s1 + laschenEnde(q, v), y0 + sg * b.pos];
      if (qSeite(q, "nach")) c[0] = qSeite(q, "nach").flach.O[0]; if (qSeite(q, "vor")) a[0] = qSeite(q, "vor").flach.O[0]; // Biegelinie der Lasche endet an der Ecke O
      l.push({ a, b: c });
    }
    for (const qq of q.quetschListe || []) { const O = qq.flach.O; l.push({ a: O, b: [O[0], y0] }); } // Biegelinie der Wand läuft bis zur Ecke O
  }
  return l;
}
// Quetschfalte-Linien der Laschen: Faltlinie O–C (rot) und Ecklinien O–P (Hilfslinien)
export function laschenQuetschLinien(laschen) {
  const out = [];
  for (const l of laschen) for (const q of l.quetschListe || []) { const f = q.flach; out.push({ art: "quetsch", a: f.O, b: f.C }, { art: "ecklinie", a: f.O, b: f.P1 }, { art: "ecklinie", a: f.O, b: f.P2 }); }
  return out;
}
