# Wo wird ein Datenpunkt verwendet? (Admin 8.3.28)

Ab **Admin 8.3.28 mit js-controller 8** zeigt der Objekte-Tab, wo ein Datenpunkt verwendet wird. Der NSPanel-Adapter meldet dort alle Datenpunkte seiner Seiten, Screensaver und Panel-Tasten.

## So geht's

1. Im Tab **Objekte** einen Datenpunkt bearbeiten (Stift) und den Reiter **Verwendung** öffnen.
2. Unter **nspanel-lovelace-ui.0** steht jede Stelle, an der der Adapter den Datenpunkt nutzt:
   - Seiten: `Überschrift (Seitenname) › Element 10: Garagentor › Wert` (ohne Namen nur `Element 2`)
   - Screensaver: `tilesTest6 › Unten 2 › Wert, Wert 2`
   - Nutzt ein Element den Datenpunkt mehrfach, stehen alle Felder hintereinander (`Wert, Setzen, Farbe an`).
   - Eine Seite, die mehrere Panels zeigen, steht nur einmal da.
   - Die Symbole rechts zeigen: liest, schreibt, reagiert auf Änderungen.

   <img src="01-seite-usage.png" width="100%"/>

3. **Klick auf eine Zeile** öffnet die Instanzeinstellungen genau an dieser Stelle: die Seite ist in der Liste gewählt, das Element ist orange umrandet und in den sichtbaren Bereich gescrollt. Der Bearbeiten-Dialog öffnet sich nicht.

   <img src="01-seite-target.png" width="100%"/>

4. Bei Thermo2-Seiten wird der passende Heizkreis und die richtige Seite der Flächen gezeigt, bei Media-Seiten die richtige Seite der Leiste.

   <img src="02-thermo2-target.png" width="100%"/>
   <img src="03-media-target.png" width="100%"/>

5. Beim Screensaver öffnet sich der Screensaver mit dem markierten Platz.

   <img src="04-screensaver-usage.png" width="100%"/>
   <img src="04-screensaver-target.png" width="100%"/>

6. Seiten aus einem Panel-Skript öffnen das Skript im Skript-Editor, möglichst auf der Zeile des Elements.

   <img src="05-skript-usage.png" width="100%"/>
   <img src="05-skript-target.png" width="100%"/>

## Prüftabelle

| Bild | Szenario | Prüfen |
|---|---|---|
| 01-seite-usage.png | `alias.0.NSPanelTest.Tor.Garage.ACTUAL`, Reiter „Verwendung“ | Einträge `Seite › Element N: Name › Feld`, kein Panelname, „liest“/„reagiert“ |
| 01-seite-target.png | Klick auf `eu_alle_rollen` | Seite links gewählt und sichtbar, „Garagentor“ orange umrandet |
| 02-thermo2-usage.png / -target.png | `alias.0.NSPanelTest.Lueftung.Bad.ACTUAL` → `eu_heizkreise` | Heizkreis 1, Seite 3/3, „Badlüfter“ orange |
| 03-media-usage.png / -target.png | `alias.0.NSPanelTest.Schalter.Steckdose_TV.ACTUAL` → `eu_medien` | Leiste auf Seite 2/3, „Fernseher“ orange |
| 04-screensaver-usage.png / -target.png | `0_userdata.0.Humidity.Actual` → `tilesTest6` | Screensaver gewählt, Platz „Feuchte“ (Unten 2) orange |
| 05-skript-usage.png / -target.png | `alias.0.Button.SET` → Skriptseite `entities2` (Skript `emu`) | Klick öffnet das Skript `emu` auf Zeile 131 (`{id: 'alias.0.Button' …}`) |
