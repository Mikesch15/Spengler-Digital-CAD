import { rueckVersatz } from "../richtung.js";
// Spengler Digital CAD – App-Features → Kern-Kommandos (rein, ohne Kern, ohne Oberfläche)
// Damit die Oberfläche keine OCCT-Details kennt: sie liefert die Daten, die sie ohnehin hat
// (Rechenergebnis aus kern/geometrie.js, Material, Ebene {o,u,v,n}, Länge, Richtung, Versatz), hier entstehen Kommandos.
import { werkzeugAuf } from "../flansch.js";
import { blechQuerschnitt, verschiebeProfil } from "./blech.js";
import { berechne } from "../geometrie.js";
import { freiesProfil } from "../profile.js";
import { folge } from "../details.js";
import { flachProfil, eckenFreiraum, eckFaktoren, gehrungEcken, gehrungLokal, teilGruppe, reichtBisAnfang, reichtBisEnde } from "../flaechenblech.js";
import { eckSchnitt2 } from "../quetschfalte.js";

const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Ebene der App ({ o, u, v, n }) → Kern-Ebene. Der Kern bildet v = n × u; eine linkshändige Ebene wäre gespiegelt → Fehler.
export function kernEbene(e, versatzNormale = 0) {
  if (!e?.u || !e?.n) throw new Error("Ebene fehlt");
  if (e.v && dot(kreuz(e.n, e.u), e.v) < 0.999) throw new Error("Ebene ist nicht rechtshändig (v ≠ n × u)");
  return { ursprung: e.o.map((w, i) => w + e.n[i] * versatzNormale), x: e.u, n: e.n };
}

// Blechteil (Vorlage, freies Profil, Blech aus Linienzug): Querschnitt aus res (berechne), extrudiert über die Länge.
// richtung: "normal" | "umgekehrt" | "symmetrisch" (wie koerper() in src/cad.js); versatz: [du, dv] in der Ebene.
export function blechTeilKommando({ res, t, ebene, laenge, richtung = "normal", versatz = [0, 0] }) {
  if (!(laenge > 0)) throw new Error("Länge muss grösser als 0 sein");
  const q = blechQuerschnitt(res, t);
  const start = -rueckVersatz(richtung, laenge);
  return {
    kommando: { op: "extrusion", profil: verschiebeProfil(q.profil, versatz[0], versatz[1]), ebene: kernEbene(ebene, start), hoehe: laenge },
    soll: { volumen: t * q.mitte * laenge, mitte: q.mitte, theta: q.theta, zuschnitt: res.zuschnitt },
  };
}

// Extrusion einer Skizze (Profile aus skizzeProfile.js) – wie koerperGeometrie(): Tiefe entlang der Ebenennormalen,
// richtung "umgekehrt" = nach hinten, "symmetrisch" = halb/halb. Ein Kommando je Aussenkontur (mit ihren Löchern).
export function extrusionKommandos({ profile, ebene, abstand, richtung = "eine" }) {
  if (!(abstand > 0)) throw new Error("Abstand muss grösser als 0 sein");
  const start = -rueckVersatz(richtung, abstand), e = kernEbene(ebene, start);
  return profile.map((p) => ({ op: "extrusion", profil: p.profil, loecher: p.loecher, ebene: e, hoehe: abstand }));
}
// Drehung einer Skizze um eine Achse der Skizze (Punkt a, Richtung d in u/v), Winkel in Grad, rechtshändig um d
// (wie LatheGeometry in drehGeometrie(): positiver Winkel dreht von der Profilseite zu Achse × Profilseite).
export function rotationKommandos({ profile, ebene, a, d, winkel }) {
  const e = kernEbene(ebene), w = (u, v) => [0, 1, 2].map((i) => ebene.u[i] * u + ebene.v[i] * v);
  const punkt = w(a[0], a[1]).map((x, i) => x + ebene.o[i]), richtung = w(d[0], d[1]);
  return profile.map((p) => {
    if (p.loecher.length) throw new Error("Drehung mit Löchern im Profil: noch nicht exakt");
    return { op: "rotation", profil: p.profil, ebene: e, winkel, achse: { punkt, richtung } };
  });
}

// Lage einer Extrusion entlang der Ebenennormalen: Boden h0 und Deckel h1 (h = Punkt · n)
export function extrusionsHoehen({ ebene, abstand, richtung = "eine" }) {
  const n = ebene.n, l = Math.hypot(...n), nn = n.map((v) => v / l), h = dot(ebene.o, nn);
  const start = -rueckVersatz(richtung, abstand);
  return { n: nn, h0: h + start, h1: h + start + abstand };
}
// Kanten einer extrudierten Form für «Abrunden/Fasen» wie in der App: "senkrecht" = gerade Kanten entlang der Extrusion
// (ohne Nähte), "quer" = Kanten in Boden- oder Deckelebene. topo: Ergebnis von { op: "topologie" }.
export function extrusionsKanten(topo, { n, h0, h1 }, art) {
  const auf = (k, hh) => [k.start, k.ende, k.mitte].every((p) => Math.abs(dot(p, n) - hh) < 1e-6);
  return topo.kanten.filter((k) => art === "senkrecht"
    ? !k.naht && k.richtung && Math.abs(Math.abs(dot(k.richtung, n)) - 1) < 1e-6
    : auf(k, h0) || auf(k, h1));
}
// Boden-/Deckelflächen einer Extrusion (für «Schale»: offen oben/unten/beide)
export function extrusionsFlaechen(topo, { n, h0, h1 }, offen) {
  const will = { oben: [h1], unten: [h0], beide: [h0, h1] }[offen] ?? [];
  return topo.flaechen.filter((f) => f.typ === "PLANE" && f.normale && Math.abs(Math.abs(dot(f.normale, n)) - 1) < 1e-6 && will.some((hh) => Math.abs(dot(f.mitte, n) - hh) < 1e-6));
}
// THREE.Matrix4 (spaltenweise elements) → 3×4 zeilenweise für { op: "matrix" }
export const matrixZeilen = (te) => [te[0], te[4], te[8], te[12], te[1], te[5], te[9], te[13], te[2], te[6], te[10], te[14]];

// ---------------------------------------------------------------- Flächenblech mit Kantenbausteinen (exakt)
// Querschnitt eines Bausteins wie bausteinKontur() in der App (kurzer Anlauf L auf der Fläche), aber mit exakten Bögen.
// xFlach: wo der Anlauf in die erste Biegung übergeht (x nach aussen ab der gezeichneten Kante) – bis dorthin ist es Fläche.
export function bausteinQuerschnitt(b0, m) {
  const b = werkzeugAuf(b0, m);
  for (const L of [1, 2, 4, 8, 16, 30]) {
    try {
      const { start, ops } = freiesProfil(0, folge(`${L} ${b.folge}`), m), res = berechne(start, ops, m.t, m.ri, m.k), v = +b.versatz || 0;
      const q = blechQuerschnitt(res, m.t), g = res.pfad[0];
      const pk = [q.profil.start, ...q.profil.segmente.flatMap((x) => [x.bis, x.bogenMitte].filter(Boolean))], xs = pk.map((p) => p[0] - L + v), ys = pk.map((p) => p[1]);
      return { profil: verschiebeProfil(q.profil, -L + v, 0), xFlach: (g?.typ === "linie" ? g.p2[0] : 0) - L + v, xmin: Math.min(...xs), xmax: Math.max(...xs), ymin: Math.min(...ys), ymax: Math.max(...ys) };
    } catch {}
  }
  return null;
}
const mal = (A, B) => { // 3×4-Matrizen (zeilenweise) verketten: A · B
  const r = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(A[i * 4] * B[j] + A[i * 4 + 1] * B[4 + j] + A[i * 4 + 2] * B[8 + j] + (j === 3 ? A[i * 4 + 3] : 0));
  return r;
};
const basisMatrix = (e) => [e.u[0], e.v[0], e.n[0], e.o[0], e.u[1], e.v[1], e.n[1], e.o[1], e.u[2], e.v[2], e.n[2], e.o[2]];
// Bauplan eines Blechs aus flaechenblech() (bl: { pts, gruppen, profile }) in der Ebene der Skizze, seite ±1 (Sichtseite).
// Korrekt gegenüber dem Anzeige-Netz: die Fläche endet an jeder Bausteinkante dort, wo die erste Biegung beginnt (xFlach),
// statt bis zur gezeichneten Kante zu laufen – sonst stünde unter der Biegung eine scharfe Plattenecke über.
// Ecken: dieselben Faktoren (Gehrung / bündig / schräg) wie Abwicklung und Netz (eckFaktoren).
export function flaechenblechPlan(bl, ebene, m, seite = 1) {
  const B = basisMatrix(ebene), t = m.t, s = seite === -1 ? -1 : 1;
  const richt = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const knick = (d1, d2) => Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]);
  const plan = { reliefs: [], platte: { op: "extrusion", profil: { start: bl.pts[0], segmente: bl.pts.slice(1).map((p) => ({ bis: p })) }, ebene: kernEbene(ebene, -t / 2), hoehe: t }, schnitte: [], prismen: [] };
  const ek = eckFaktoren(bl.gruppen, bl.profile, bl.opt);
  // Gehrung im Biegebereich: an jeder Aussenecke zweier einfacher Flansche enden beide Biegezonen in derselben senkrechten Ebene durch die Ecke der Biegelinien
  // (halbiert den Winkel der Kanten); darüber (gerade Wand) gilt weiter der Schnitt der Ecke. So ragt keine Ecke des Nachbarflanschs über den Biegebereich hinaus.
  const nE = bl.gruppen.length, ecke = gehrungEcken(bl.gruppen, bl.profile, bl.opt, t, s, [...(bl.quetsch?.keys?.() || [])]);
  bl.gruppen.forEach((g, k) => {
    const p = bl.profile[k]; if (!p?.baustein) return;
    const bq = bausteinQuerschnitt(p.baustein, m); if (!bq) throw new Error(`Baustein «${p.baustein.name ?? p.baustein.folge}» lässt sich nicht rechnen`);
    const tg = teilGruppe(g, p), pk2 = tg ? tg.punkte : g.punkte; // Teilstück: der Baustein liegt nur zwischen von und bis
    for (let i = 1; i < pk2.length; i++) {
      const a = pk2[i - 1], b = pk2[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
      const d = richt(a, b);
      const k0 = i > 1 ? Math.tan(knick(richt(pk2[i - 2], a), d) / 2) : ek[k].k0, e0 = i > 1 ? 0 : ek[k].e0 || 0;
      const k1 = i < pk2.length - 1 ? Math.tan(knick(d, richt(b, pk2[i + 1])) / 2) : ek[k].k1, e1 = i < pk2.length - 1 ? 0 : ek[k].e1 || 0;
      // lokal: x nach aussen (d rechtwinklig), y = Sichtseite, z entlang der Kante ab a
      const lokal = [d[1], 0, d[0], a[0], -d[0], 0, d[1], a[1], 0, s, 0, 0], M = mal(B, lokal);
      const ky0 = i > 1 ? 0 : ek[k].ky0 || 0, ky1 = i < pk2.length - 1 ? 0 : ek[k].ky1 || 0, ecken = [[bq.xmin, bq.ymin], [bq.xmin, bq.ymax], [bq.xmax, bq.ymin], [bq.xmax, bq.ymax]];
      const z0 = Math.min(...ecken.map(([x, y]) => -x * k0 - y * ky0)) + e0 - 1, z1 = L + Math.max(...ecken.map(([x, y]) => x * k1 + y * ky1)) - e1 + 1;
      // Gehrung (siehe kern/flaechenblech.js gehrungEcken): im Biegebereich oder – an Ecken mit Quetschfalte – über die ganze Höhe
      const gehr = [], hr = [{ punkt: [0, 0, e0], normale: [-k0, -ky0, -1] }, { punkt: [0, 0, L - e1], normale: [-k1, -ky1, 1] }];
      let zlo = z0, zhi = z1; const ebenenWerte = (gl) => ecken.map(([x, y]) => gl.z0 + gl.zx * x + gl.zy * y);
      if (i === 1 && ecke.has(k)) { const gl = gehrungLokal(ecke.get(k), a, d, s, 0, true);
        if (gl) { const dK = gl.voll ? bl.opt?.kuerzen?.[`${k}:start`] || 0 : 0, eb = { punkt: [0, 0, gl.z0 + dK], normale: [gl.zx, gl.zy, -1] }; if (gl.voll) { hr[0] = eb; zlo = Math.min(zlo, Math.min(...ebenenWerte(gl)) - 1); if (dK > 0) gehr.push({ punkt: [0, 0, gl.z0], normale: eb.normale, H: ecke.get(k).H, ersetzt: 0 }); } else gehr.push({ ...eb, H: gl.H, ersetzt: 0 }); } }   // Quetschfalte: der Flansch unter der Falte endet am Saum (gekürzt); im Biegebereich unten bleibt die Gehrung an der Ecklinie (sonst Lücke an der Ecke)
      if (i === pk2.length - 1 && ecke.has((k + 1) % nE)) { const gl = gehrungLokal(ecke.get((k + 1) % nE), a, d, s, 0, false);
        if (gl) { const dK = gl.voll ? bl.opt?.kuerzen?.[`${k}:ende`] || 0 : 0, eb = { punkt: [0, 0, gl.z0 - dK], normale: [-gl.zx, -gl.zy, 1] }; if (gl.voll) { hr[1] = eb; zhi = Math.max(zhi, Math.max(...ebenenWerte(gl)) + 1); if (dK > 0) gehr.push({ punkt: [0, 0, gl.z0], normale: eb.normale, H: ecke.get((k + 1) % nE).H, ersetzt: 1 }); } else gehr.push({ ...eb, H: gl.H, ersetzt: 1 }); } }
      plan.prismen.push({
        flach: flachProfil(p),   // flacher Falz/Saum: wird beim Bauen an den Flanschen zurückgeschnitten
        extrusion: { op: "extrusion", profil: bq.profil, ebene: { ursprung: [0, 0, zlo], x: [1, 0, 0], n: [0, 0, 1] }, hoehe: zhi - zlo },
        halbraeume: hr,
        gehrung: gehr,
        m: M,
      });
      if (bq.xFlach < -1e-9) plan.schnitte.push({ quader: { min: [bq.xFlach, -t, 0], max: [1, t, L] }, m: M }); // Fläche bis zum Biegebeginn kürzen
    }
  });
  // Runde Freistellung der Biegezone: Zylinder (Achse senkrecht zur Platte, Radius = Biegeradius + Blechstärke) um die Ecke der beiden Biegelinien
  const n = bl.gruppen.length;
  if (bl.opt?.freistellung !== "keine" && ["gehrung", "gehrung45"].includes(bl.opt?.ecken || "gehrung")) for (let k = 0; k < n; k++) {
    const kv = (k - 1 + n) % n, gk = bl.gruppen[k], gv = bl.gruppen[kv], pk = bl.profile[k], pv = bl.profile[kv];
    if (kv === k || !gk.gerade || !gv.gerade || bl.quetsch?.has?.(k) || pk?.biegungen?.length !== 1 || pv?.biegungen?.length !== 1 || !pk.baustein || !pv.baustein) continue;
    if (!reichtBisAnfang(pk) || !reichtBisEnde(pv)) continue; // Teilstück erreicht die Ecke nicht
    const V0 = gk.punkte[0], dn = richt(V0, gk.punkte[1]), dp = richt(V0, gv.punkte.at(-2));
    if (!(knick(dn, dp) > 0)) continue; // nur Aussenecken
    const rB = (p) => (p.biegungen[0].ri ?? p.ri ?? 1) + (p.t || t), r = +bl.opt?.freistellungMass > 0 ? +bl.opt.freistellungMass : Math.max(rB(pk), rB(pv)); // Radius der runden Freistellung: automatisch = äusserer Biegeradius, sonst vorgegeben
    let O; try { O = eckSchnitt2(V0, dn, dp, pk.biegungen[0].abstand, pv.biegungen[0].abstand); } catch { continue; }
    const fr = bl.opt?.ecken === "gehrung45" ? null : eckenFreiraum(V0, dn, dp, t, +bl.opt?.freistellungMass > 0 ? +bl.opt.freistellungMass : Math.max(rB(pk), rB(pv))); // 90°-Schnittkanten: Viereck statt Kreis
    if (fr) { const hy = Math.max(rB(pk), rB(pv)) - t / 2 + 0.1, z0 = s === -1 ? -hy : -t; plan.reliefs.push({ zyl: { r: fr.r, h: hy + t, basis: [fr.c[0], fr.c[1], z0], achse: [0, 0, 1] }, m: B }); continue; } // rundes Loch über den Biegebereichen im Eck (Wände bleiben)
    plan.reliefs.push({ zyl: { r, h: 2 * (r - t / 2) + 0.2, basis: [O[0], O[1], -(r - t / 2) - 0.1], achse: [0, 0, 1] }, m: B });
  }
  return plan;
}
// Plan ausführen (x = Kommando-Funktion des Kerns): Fläche kürzen, Profile auf Länge/Gehrung schneiden, alles vereinigen
export async function baueFlaechenblech(x, plan) {
  let k = (await x(plan.platte)).id;
  for (const s of plan.schnitte) {
    const q = (await x({ op: "quader", ...s.quader })).id, w = (await x({ op: "matrix", ziel: q, m: s.m })).id;
    k = (await x({ op: "boolesch", art: "abziehen", a: k, b: w })).id;
  }
  const flache = [], werkzeuge = [];
  for (const p of plan.prismen) {
    let z = null;
    if (p.gehrung?.length) try { // Biegebereich (unten): statt der Eckenebene der Wand die Gehrungsebene; darüber (gerade Wand) bleibt der Eckenschnitt samt Kürzung
      const H = Math.max(...p.gehrung.map((g) => g.H)), kasten = async () => (await x({ op: "quader", min: [-1e5, -1e4, -1e5], max: [1e5, H, 1e5] })).id;
      let tief = (await x({ op: "boolesch", art: "schneiden", a: (await x(p.extrusion)).id, b: await kasten() })).id, hoch = (await x({ op: "boolesch", art: "abziehen", a: (await x(p.extrusion)).id, b: await kasten() })).id;
      for (const h of p.halbraeume) hoch = (await x({ op: "halbraum", ziel: hoch, ...h })).id;
      for (let j = 0; j < p.halbraeume.length; j++) if (!p.gehrung.some((g) => g.ersetzt === j)) tief = (await x({ op: "halbraum", ziel: tief, ...p.halbraeume[j] })).id;
      for (const g of p.gehrung) tief = (await x({ op: "halbraum", ziel: tief, punkt: g.punkt, normale: g.normale })).id;
      z = (await x({ op: "boolesch", art: "vereinigen", a: tief, b: hoch })).id;
    } catch { z = null; /* Gehrung nicht möglich: Prisma bleibt wie berechnet */ }
    if (!z) { z = (await x(p.extrusion)).id; for (const h of p.halbraeume) z = (await x({ op: "halbraum", ziel: z, ...h })).id; }
    z = (await x({ op: "matrix", ziel: z, m: p.m })).id;
    if (p.flach) { flache.push(z); continue; }   // flache Profile (Falz, Saum) kommen zuletzt und werden zurückgeschnitten
    werkzeuge.push(z); k = (await x({ op: "boolesch", art: "vereinigen", a: k, b: z })).id;
  }
  for (let z of flache) {   // Falz/Saum endet an einem Flansch (Wand), den er sonst durchstösst: an der Innenfläche des Flanschs zurückschneiden (Halbraum), damit er nicht durch die Wand ragt
    for (const w of werkzeuge) {
      try {
        const sc = await x({ op: "boolesch", art: "schneiden", a: z, b: w }); if (!((await x({ op: "eigenschaften", ziel: sc.id })).volumen > 0.02)) continue;
        const g = (await x({ op: "eigenschaften", ziel: z })).grenzen, mz = [0, 1, 2].map((i) => (g.min[i] + g.max[i]) / 2), rad = Math.hypot(...[0, 1, 2].map((i) => g.max[i] - g.min[i])) / 2;
        const fl = (await x({ op: "topologie", ziel: w })).flaechen.filter((f) => f.typ === "PLANE" && f.normale && f.flaeche > 1);
        let best = null; for (const f of fl) { const dist = [0, 1, 2].reduce((a, i) => a + (mz[i] - f.mitte[i]) * f.normale[i], 0); if (Math.abs(dist) < rad && dist > 0 && (!best || dist > best.dist)) best = { f, dist }; }   // Innenfläche: das Falzzentrum liegt vor ihr (Aussenseite des Flanschs liegt dahinter)
        if (best) z = (await x({ op: "halbraum", ziel: z, punkt: best.f.mitte, normale: best.f.normale.map((v) => -v) })).id;
        else z = (await x({ op: "boolesch", art: "abziehen", a: z, b: w })).id;
      } catch { /* kein Überschnitt oder Schnitt nicht berechenbar */ }
    }
    werkzeuge.push(z); k = (await x({ op: "boolesch", art: "vereinigen", a: k, b: z })).id;
  }
  for (const r of plan.reliefs || []) { const q = (await x(r.extr ? { op: "extrusion", ...r.extr } : r.zyl ? { op: "zylinder", ...r.zyl } : { op: "quader", ...r.quader })).id, w = (await x({ op: "matrix", ziel: q, m: r.m })).id; k = (await x({ op: "boolesch", art: "abziehen", a: k, b: w })).id; } // Freistellungen
  return k;
}
