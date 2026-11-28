// Grundriss einer Einlaufblech-Aufnahme als SVG (CAD-Stil, Farben über CSS-Klassen aus cad.html). Wird im Werkzeug Massaufnahme und im Druck benutzt.
import { grundriss } from "../kern/grundriss.js";

// stuecke: [{laenge_mm, winkel_grad, gehrung_links, gehrung_rechts}]; opt: B, H (Zeichenfläche), nummern (Stücknummern zeigen), laengen (Längen zeigen)
export function grundrissSvg(stuecke, { B = 300, H = 170, nummern = true, laengen = false, dachseite = "rechts" } = {}) {
  if (!stuecke?.length) return "";
  const g = grundriss(stuecke, [0, 0], { dachseite }), pts = g.flatMap((s) => [s.start, s.ende]), pad = 18;
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0);
  const sc = Math.min((B - 2 * pad) / w, (H - 2 * pad) / h), ox = pad + (B - 2 * pad - w * sc) / 2, oy = pad + (H - 2 * pad - h * sc) / 2;
  const T = ([x, y]) => [ox + (x - x0) * sc, oy + (y - y0) * sc];
  let l = "", ecken = "", nr = "";
  for (const s of g) {
    const [a, b] = [T(s.start), T(s.ende)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, sg = dachseite === "links" ? -1 : 1, rx = (-dy / n) * 5 * sg, ry = (dx / n) * 5 * sg; // Dachseite (rechts: y nach unten)
    l += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" class="gl"/><line x1="${(a[0] + rx).toFixed(1)}" y1="${(a[1] + ry).toFixed(1)}" x2="${(b[0] + rx).toFixed(1)}" y2="${(b[1] + ry).toFixed(1)}" class="gd"/>`;
    if (nummern && g.length <= 40) nr += `<text x="${((a[0] + b[0]) / 2 - rx * 2).toFixed(1)}" y="${((a[1] + b[1]) / 2 - ry * 2 + 3).toFixed(1)}" class="gn">${s.i + 1}${laengen ? ` · ${Math.round(s.laenge)}` : ""}</text>`;
    if (s.eckeEnde) ecken += `<circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="4.5" class="ge ${s.eckeEnde.typ}"/>`;
  }
  const a0 = T(g[0].start);
  return `<svg class="grundriss" viewBox="0 0 ${B} ${H}" role="img" aria-label="Grundriss der Massaufnahme">${l}${ecken}${nr}<circle cx="${a0[0].toFixed(1)}" cy="${a0[1].toFixed(1)}" r="3" class="gs"/></svg>
    <small class="grlegende"><span class="mm innen"></span> Innenecke <span class="mm aussen"></span> Aussenecke · gestrichelt = Dachseite (${dachseite} der Laufrichtung) · Punkt = Anfang</small>`;
}
