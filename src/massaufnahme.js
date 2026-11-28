// Werkzeug «Massaufnahme»: Massaufnahmen der Spengler-Digital-App holen, prüfen, als Bauteile erzeugen und aktuell halten.
// Alles in einem Fenster: Projekt wählen → Aufnahmen mit Status und Grundriss → Bauteile erzeugen / im Modell aktualisieren.
import { ausAppZeile, status as impStatus } from "../kern/austausch.js";
import { erzeuge, abweichungen, aktualisiereAusMessung } from "../kern/generator/index.js";
import { grundriss } from "../kern/grundriss.js";

const STUFE = { bereit: ["✔ bereit", "ok"], warnung: ["⚠ Warnung", "warn"], fehler: ["✖ fehlerhaft", "fehler"], ohneGenerator: ["○ noch kein Generator", "grau"] };

export function massaufnahmeModul(ctx) {
  const { esc } = ctx, $ = (id) => document.getElementById(id);
  const st = { projekte: null, projektId: null, mass: null, meldung: "", laeuft: false };
  const fehlerText = (e) => e?.art === "netz" ? "Keine Verbindung zur App – bitte später erneut versuchen." : e?.message || String(e);
  const bauteileVon = (id) => ctx.getDoc().features.filter((f) => f.herkunft?.messaufnahmeId === id);

  // Grundriss der Aufnahme als Skizze im Stil des CAD (Linien in Textfarbe, Ecken in Akzent/Warnfarbe, Dachseite rechts der Laufrichtung gestrichelt)
  function grundrissSvg(u) {
    const p = impStatus(u).cad; if (!p?.stuecke) return "";
    const g = grundriss(p.stuecke), pts = g.flatMap((s) => [s.start, s.ende]);
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0);
    const B = 300, H = 170, pad = 16, sc = Math.min((B - 2 * pad) / w, (H - 2 * pad) / h), T = ([x, y]) => [pad + (x - x0) * sc + ((B - 2 * pad) - w * sc) / 2, pad + (y - y0) * sc + ((H - 2 * pad) - h * sc) / 2];
    let l = "", ecken = "", nr = "";
    for (const s of g) {
      const [a, b] = [T(s.start), T(s.ende)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, rx = -dy / n * 5, ry = dx / n * 5; // rechts der Laufrichtung (y nach unten)
      l += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" class="gl"/><line x1="${(a[0] + rx).toFixed(1)}" y1="${(a[1] + ry).toFixed(1)}" x2="${(b[0] + rx).toFixed(1)}" y2="${(b[1] + ry).toFixed(1)}" class="gd"/>`;
      if (g.length <= 12) nr += `<text x="${((a[0] + b[0]) / 2 - rx * 2).toFixed(1)}" y="${((a[1] + b[1]) / 2 - ry * 2 + 3).toFixed(1)}" class="gn">${s.i + 1}</text>`;
      if (s.eckeEnde) ecken += `<circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="4.5" class="ge ${s.eckeEnde.typ}"/>`;
    }
    const a0 = T(g[0].start);
    return `<svg class="grundriss" viewBox="0 0 ${B} ${H}" role="img" aria-label="Grundriss der Massaufnahme">${l}${ecken}${nr}<circle cx="${a0[0].toFixed(1)}" cy="${a0[1].toFixed(1)}" r="3" class="gs"/></svg>
      <small class="grlegende"><span class="mm innen"></span> Innenecke <span class="mm aussen"></span> Aussenecke · gestrichelt = Dachseite (rechts der Laufrichtung) · Punkt = Anfang</small>`;
  }

  function karte(u) {
    const s = impStatus(u), [t, k] = STUFE[s.stufe], teile = bauteileVon(u.quelle.id), id = esc(u.quelle.id);
    const info = s.cad ? (s.cad.schenkel.length ? `${s.cad.schenkel.length} Schenkel, ${s.cad.dicke_mm} mm` : `Mass A ${s.cad.mass_a_mm}, ${s.cad.winkel_grad}°, ${s.cad.stueck} Stücke, ${s.cad.dicke_mm} mm`) : "";
    const abw = teile.filter((f) => abweichungen(f).length).length;
    return `<li><div class="mkopf"><b>${esc(u.titel || u.art)}</b><span class="mmarke ${k}">${t}</span>${teile.length ? `<span class="mmarke grau">${teile.length} im Modell${abw ? `, ${abw} geändert` : ""}</span>` : ""}</div>
      <small>${esc(u.art)} · ID ${id}${info ? " · " + esc(info) : ""}</small>
      ${[...s.fehler, ...s.warnungen].map((x) => `<small class="mbefund ${s.ok ? "warn" : "fehler"}">${esc(x)}</small>`).join("")}
      ${grundrissSvg(u)}
      ${s.ok ? `<div class="mknoepfe">${s.cad ? (teile.length ? `<button class="knopf klein haupt" data-ma="aktualisieren" data-mid="${id}">Im Modell aktualisieren</button><button class="knopf klein" data-ma="erzeugen" data-mid="${id}">Nochmals erzeugen</button>` : `<button class="knopf klein haupt" data-ma="erzeugen" data-mid="${id}">Bauteile erzeugen</button>`) : `<button class="knopf klein" data-ma="merken" data-mid="${id}">Ins Modell übernehmen</button>`}</div>` : ""}</li>`;
  }

  function html() {
    if (!ctx.angemeldet()) return '<p>Für die Massaufnahmen der App ist die Anmeldung nötig.</p><div class="reihe ohnerand"><button class="knopf haupt" data-ma="anmelden">Zum Konto …</button></div>';
    if (!st.projekte) return '<p class="hinweis">Lade Projekte …</p>';
    const opt = st.projekte.map((p) => `<option value="${esc(p.id)}" ${String(p.id) === String(st.projektId) ? "selected" : ""}>${esc([p.order_no, p.name].filter(Boolean).join(" · "))}</option>`).join("");
    return `<label class="feld"><span>Projekt der App</span><select id="maProjekt"><option value="">– wählen –</option>${opt}</select></label>
      <div class="reihe ohnerand"><button class="knopf klein" data-ma="laden" ${st.projektId ? "" : "disabled"}>Massaufnahmen neu laden</button></div>
      ${!st.projektId ? '<p class="hinweis">Projekt wählen, dann erscheinen seine Massaufnahmen.</p>' : st.mass == null ? '<p class="hinweis">Lade Massaufnahmen …</p>' : !st.mass.length ? '<p class="hinweis">Dieses Projekt hat keine Massaufnahmen.</p>' : `<ul class="massliste">${st.mass.map(karte).join("")}</ul>`}`;
  }
  const zeichne = () => { $("maInhalt").innerHTML = html(); $("maMeldung").textContent = st.meldung; };

  async function projekteLaden() { try { st.projekte = await ctx.client().appProjekte({ archiviert: false }); } catch (e) { st.projekte = []; st.meldung = fehlerText(e); } zeichne(); }
  async function massLaden() {
    if (!st.projektId) { st.mass = null; return zeichne(); }
    st.mass = null; zeichne();
    try { const p = st.projekte.find((x) => String(x.id) === String(st.projektId)); st.mass = (await ctx.client().appMassaufnahmen(st.projektId)).map((z) => ausAppZeile(z, p)); st.meldung = ""; } catch (e) { st.mass = []; st.meldung = fehlerText(e); }
    zeichne();
  }
  async function oeffnen() {
    $("massaufnahme").hidden = false; st.meldung = ""; st.mass = null; st.projekte = null; zeichne();
    if (!ctx.angemeldet()) return;
    st.projektId = ctx.getDoc().appProjekt?.id ?? st.projektId; await projekteLaden(); if (st.projektId) await massLaden();
  }
  const zu = () => { $("massaufnahme").hidden = true; };
  const merken = (u) => { const d = ctx.getDoc(); d.massaufnahmen = [...(d.massaufnahmen || []).filter((x) => x.quelle.id !== u.quelle.id), u]; ctx.speichern?.(); };

  function erzeugen(u) {
    const r = erzeuge(u); if (!r.ok) { st.meldung = r.fehler.join(" "); return zeichne(); }
    merken(u); const alt = bauteileVon(u.quelle.id);
    if (alt.length && !confirm(`Es gibt schon ${alt.length} Bauteil(e) aus dieser Massaufnahme. Zusätzlich noch einmal erzeugen?`)) return;
    r.teile.forEach((t) => ctx.neuesProfil(t)); zu();
    ctx.status(`${r.teile.length} Bauteil(e) aus Massaufnahme «${u.titel || u.art}» erzeugt.` + (r.warnungen.length ? " Hinweis: " + r.warnungen.join(" ") : ""));
  }
  function aktualisieren(u) {
    merken(u); let n = 0, fehl = [], geschuetzt = 0;
    for (const f of bauteileVon(u.quelle.id)) {
      const r = aktualisiereAusMessung(f, u);
      if (!r.ok) { fehl.push(`${f.name}: ${r.fehler.join(" ")}`); continue; }
      if (!r.geaendert) continue;
      if (abweichungen(f, ctx.dicke(f)).length && !confirm(`«${f.name}» wurde im CAD geändert. Mit den neuen Messwerten überschreiben?`)) { geschuetzt++; continue; }
      ctx.wendeAn(f, r); n++;
    }
    st.meldung = `${n} Bauteil(e) aktualisiert${geschuetzt ? `, ${geschuetzt} wegen CAD-Änderung nicht überschrieben` : ""}${fehl.length ? ". " + fehl.join(" ") : ""}.`;
    if (n) ctx.regen(); zeichne();
  }

  function binden() {
    $("massaufnahme").addEventListener("click", async (e) => {
      const a = e.target.closest("[data-ma]")?.dataset.ma; if (!a) return;
      const u = st.mass?.find((x) => String(x.quelle.id) === e.target.closest("[data-ma]").dataset.mid);
      if (a === "anmelden") { zu(); return ctx.zumKonto(); }
      if (a === "laden") return massLaden();
      if (a === "erzeugen" && u) return erzeugen(u);
      if (a === "aktualisieren" && u) return aktualisieren(u);
      if (a === "merken" && u) { merken(u); st.meldung = `Massaufnahme «${u.titel || u.art}» ins Modell übernommen (Originalwerte gesichert).`; zeichne(); }
    });
    $("massaufnahme").addEventListener("change", (e) => { if (e.target.id === "maProjekt") { st.projektId = e.target.value || null; massLaden(); } });
    $("maZu").onclick = zu;
  }
  return { oeffnen, binden };
}
