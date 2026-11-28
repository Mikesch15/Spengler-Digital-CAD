# Austauschformat App → CAD (Phase 1)
`kern/austausch.js`, Schema `sdcad.massaufnahme` Version 1. Test: `test/austausch.test.js` (Referenz `test/daten/app-freies-profil-111.json`, echte App-Aufnahme).
- Umschlag: `quelle.id` (= `measurements.id`), `projekt.id` (= `projects.id`; Auftragsnr. nur Anzeige), `art`, `material{code,staerke_mm}`, `einheiten` (mm, grad, m2), `messwerte` = Originalstand der App (nie verändert), `anhaenge`.
- `pruefe()` liefert `fehler`/`warnungen`/`cad` (normierte Parameter, getrennt von den Messwerten). Fehlerhafte Aufnahmen lassen sich nicht übernehmen.
- Art ohne Generator wird importiert, aber markiert («noch kein Generator»). Aktuell Generator-fähig: `freies_profil`.
- Übergabe: Datei › Projekte › Projekt wählen › «Massaufnahmen aus der App laden» (liest `measurements` per RLS) › «Ins Modell übernehmen» → `doc.massaufnahmen[]` (Original bleibt im .sdcad).
- Offen: Anhänge (Fotos/Skizzen) nur als Verweis-Struktur, Tabelle/Storage der App noch nicht angebunden; Zahlen-Text der App (`staerke_mm` als String) wird beim Import zur Zahl; Material-Code «3» ist noch nicht auf CAD-Material abgebildet.

## Phase 2: Generator «Freies Profil»
`kern/generator/freiesProfil.js` (Test `test/generator.test.js`): Umschlag → Profil-Features (ein Feature je verschiedene Länge, Stück = Anzahl). Abwicklung/Werkstattblatt kommen aus dem bestehenden Profil-Feature (exakter Kern).
- Knopf «Bauteil erzeugen» in der Importliste; Feature trägt `herkunft` (Messaufnahme-/Projekt-ID, Schema-Version, eingefrorene Original-Schenkel). `abweichungen(f)` meldet CAD-Änderungen gegenüber der Messung (noch keine Anzeige in der Oberfläche).
- Winkel der App (= Biegung VOR dem Schenkel) → CAD-Zeilen (Biegung NACH dem Schenkel); ±180° = Umschlag. Der Winkel am 1. Schenkel (Startdrehung) wird wie beim bisherigen Senden ignoriert (Warnung).
- Material: Zuordnung nur über die Blechstärke; fehlt sie in den Einstellungen, wird ein Standardmaterial genommen und gewarnt.
- Profil-Dialog zeigt die Box «Aus Massaufnahme N» (wie gemessen / im CAD geändert + Liste) und «Auf Messwerte zurücksetzen» (auf die eingefrorenen Originalwerte). App-Test: `tests/app-kern/massimport.mjs` (Screenshots mit `SHOT=<ordner>`).
- «Aus App aktualisieren» im Profil-Dialog holt die aktuelle Aufnahme (`appMassaufnahme`), ordnet über die Länge zu (`aktualisiereAusMessung`), fragt bei im CAD geänderten Massen vor dem Überschreiben. Die Blechstärke/Material wird dabei NICHT neu zugeordnet.
- Werkstattblatt: Kopf zeigt «Messung Nr. N (geändert)», bei Abweichung eine Zeile «Gegenüber der Messung geändert».

## Phase 3: «Einlaufblech gerade»
`kern/generator/einlaufblechGerade.js` (Verteiler `kern/generator/index.js`, Test `test/einlaufblech.test.js`, Referenz `test/daten/app-einlaufblech-98.json`).
- Profil: Umschlag unten (−180°) · Mass A · Biegung −(180° − Winkel) · Restbreite · Umschlag oben (+180°); Vorzeichen so, dass die Umschläge wie in der App-Schnittzeichnung (js/11) liegen (geprüft per Screenshot-Vergleich und Pfadrechnung).
- Ein Bauteil je Stücklänge (+ Gehrungsseite), Stück = Anzahl. Länge = `pieces[].laenge` (inkl. Überlappung/Endzugabe der App).
- Die App speichert die Umschläge nicht (Firmeneinstellung): Umschlag gesamt = Abwicklung − Mass A − Restbreite, je zur Hälfte oben/unten angenommen (Warnung).
- CAD-Zuschnitt (mit Biegezugaben) weicht leicht von der App-«Abwicklung» ab (Referenz: 200.3 vs 200 mm), die App summiert nur Schenkel.
- Gehrung (`kern/profilGehrung.js`, Test `test/profilgehrung.test.js`): `f.gehrung = {achse, winkel 45, start/ende: {innen}}`. Schnittebene enthält die Ecklinie (Schenkel A); die Länge gilt auf der Ecklinie, der Folgeschenkel (Restbreite) wird bei «Ecke aussen» länger, bei «Ecke innen» kürzer (±Schenkelbreite bei 45°). Netz: Endflächen-Punkte verschoben; exakter Kern: Halbräume. Im Profil-Dialog umschaltbar. Annahme: die App speichert nicht, ob die Ecke innen/aussen liegt → «aussen» voreingestellt (Warnung).
- Zuschnitt-Prüfung gegen 3D (`pruefe3D`) gilt nicht für Teile mit Gehrung.
- Nicht umgesetzt: Winkel der Eckstücke (immer 45°-Gehrung für 90°-Ecken), Montage von links/rechts (enges Mass A), GAVA-Haltebleche, Stossüberlappung als Geometrie.
- Alle Teile eines Imports liegen am gleichen Ursprung übereinander (wie beim freien Profil) – Anordnung steht noch aus.

## Richtung und Grundriss (Werkzeug Massaufnahme)
- **Richtung wie in der App:** Die App zeichnet Winkel im Uhrzeigersinn (Bildschirm, y nach unten), das CAD gegen den Uhrzeigersinn → der Generator «Freies Profil» spiegelt die Biegewinkel (Vorzeichen; Umschläge ±180° behalten ihr Vorzeichen – die Seite stimmt so mit der App-Zeichnung überein, per Bildvergleich am Referenzprofil geprüft) und übernimmt den Winkel des 1. Schenkels als Startrichtung (`f.start`). Einlaufblech: Startrichtung −90° (A-Schenkel nach unten), Umschlag unten rechts, Biegung rechts, Umschlag oben links = Bild der App-Schnittzeichnung (Wand links, Dachseite rechts).
- **Grundriss** (`kern/grundriss.js`, Test `test/grundriss.test.js`): Vorschau im Werkzeug: Stücke Ende an Ende wie im App-Grundriss. Das Modell nutzt `grundriss(…, {stoss: true})`: gerade Stösse überlappen (Folgestück beginnt nach Stoss/Stoss-Länge), Gehrungsecken liegen an der Ecklinie, `winkel` nach dem Stück, positiv = Rechtsknick. Je Stück ein Bauteil mit freier Querschnittsebene (`f.ebeneFrei`, Ebene `frei:<id>`, Ursprung am Stückende, u = rechts, v = oben, Normale = −Laufrichtung); Ecklinie im Ursprung; als Komponente gruppiert.
- **Innen-/Aussenecke:** Profil (Dachseite) liegt rechts der Laufrichtung (Blick entlang der Laufrichtung, wie die App-Schnittzeichnung). Rechtsknick (+) = Innenecke, Linksknick (−) = Aussenecke. Das ist aus Zeichnung und echten Aufnahmen abgeleitet (geschlossene Schleife mit −90° um ein Objekt → Aussenecken), die App speichert die Dachseite nicht explizit → bitte am Objekt prüfen; Grundriss-Vorschau im Werkzeug zeigt Ecken und Dachseite.

## Überlappung (Steckenden), Gehrungswinkel, Werkstattblätter
- **Konisches Steckende** (`f.steck = {seite, laenge, dA, achse}`; `kern/profilGehrung.js` `steckVersatz`, Test `tests/app-kern/steckende.mjs`): kein separates Stossblech. Das Stück verjüngt sich über seine ganze Länge (ruled Loft im exakten Kern) vom breiten Querschnitt zu einem engen Ende (Mass A − 2 mm = `massAEng`, entlang der Winkelhalbierenden nach innen versetzt, ≈ 3.5 mm), das auf der Überlappung (70 mm) ins breite Anfangsende des Nachbarstücks passt. Der Versatz wird numerisch so bestimmt, dass sich die Blechquerschnitte (Umschläge/Biegungen) an der Stelle, wo das Stück den Nachbarn verlässt, nicht berühren (+0.1 mm Spiel). Der Durchdringungsschutz schneidet nichts zurück (Gegenprobe ohne Steckende: 5 Überschneidungen). Montage von links = Stückende eng, sonst der Anfang. Das Anzeige-Netz (ohne CAD-Kern) zeigt das Stück zylindrisch (ohne Verjüngung).
- **Dachseite:** im Werkzeug Massaufnahme je Aufnahme wählbar (Standard: links der Laufrichtung; rechts = Bild der App-Schnittzeichnung). Links = Querschnitt gespiegelt, Knick zur Dachseite = Innenecke.
- **Aussenecken im exakten Kern:** die Extrusion wird vor dem Gehrungsschnitt um tan(w)·Schenkelbreite verlängert (Halbräume können nur wegschneiden).
- **Doppelter Umschlag:** aufeinanderfolgende Umschläge wechseln im CAD das Vorzeichen (S-Falz wie in der App), sonst faltet der zweite Umschlag auf die erste Lage zurück (ungültiger Körper).
- **Massaufnahme-Werkzeug:** Projektsuche und Schalter «auch archivierte Projekte».
- **Gehrungswinkel:** beliebig (Dialogfeld «Gehrungswinkel», 0° < w < 90°, Schnitt zur Querschnittsebene); aus dem Grundriss = halber Knickwinkel (Knick 135° → 67.5°, 60° → 30°). Knickwinkel |w| ≥ 180° werden abgelehnt.
- **Werkstattblätter:** neu gestaltet im Stil des CAD (Kopfband, Karten, Tabellen), gleiche Teile (Querschnitt, Länge, Material, Gehrung, Steckende) auf EINEM Blatt mit Gesamtstückzahl und Positionsmarken; Montageübersicht je Massaufnahme mit Grundriss und Positionsliste.
