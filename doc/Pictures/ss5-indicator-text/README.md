# Kacheln-Bildschirmschoner: Text unter dem Icon

## So geht's

Im Bildschirmschoner der Version **Kacheln** kann ein Indikator sein Symbol nach oben rücken und darunter seinen
Wert als Text zeigen – zum Beispiel `21,5°C` unter dem Thermometer oder `offen` unter dem Fenster. Das Symbol behält
dabei seine Größe.

1. Im Tab **Screensaver** den Bildschirmschoner mit der Version **Kacheln** wählen.
2. Oben auf einen Indikator klicken. Im Dialog das Häkchen **Text unter dem Icon anzeigen** setzen. Das Fragezeichen
   daneben führt zur Erklärung in der Dokumentation.
3. Jetzt erscheinen auch die Felder für den Wert: Einheit, Faktor und Nachkommastellen, bei Ein/Aus-Datenpunkten
   **Text bei wahr** und **Text bei falsch** (zum Beispiel „offen“ und „zu“). Ist für den aktuellen Zustand kein
   Text gesetzt, bleibt die Zeile leer – `true`/`false` erscheint nie.
4. Wer statt des Werts etwas anderes zeigen will, trägt es unter dem Häkchen in **Text (leer = Wert des
   Datenpunkts)** ein: einen festen Text wie „Außen“ oder über **...** einen Datenpunkt – dann steht dessen Inhalt
   da. Bei einem Zahlen-Datenpunkt gelten Einheit, Faktor und Nachkommastellen des Dialogs (leere Einheit = die des
   Datenpunkts), bei allem anderen blendet der Dialog diese Felder aus; ein Ein/Aus-Datenpunkt zeigt nichts. Leer
   lassen zeigt den eigenen Wert.
   (Nur bei Datenpunkten, nicht bei Templates.)
5. **Übernehmen** und **Speichern**.

![Item-Dialog eines Indikators mit dem Häkchen „Text unter dem Icon anzeigen“, dem leeren Feld „Text (leer = Wert des Datenpunkts)“ und den Feldern für den Wert](admin-indikator-text-option.png)

Steht im Feld **Text** die ID eines Zahlen-Datenpunkts, zeigt das Panel dessen Wert. Der Abschnitt **Wert** bleibt
sichtbar und gilt für diesen Datenpunkt; bei leerer Einheit nimmt er die Einheit dieses Datenpunkts (hier `%`):

![Item-Dialog: Temperatur-Indikator, im Feld Text die ID des Feuchte-Datenpunkts, Einheit leer (Platzhalter %), 0 Nachkommastellen, Vorschau „23 %“](admin-indikator-text-zahl-datenpunkt.png)

Gut zu wissen:

- Das Häkchen gibt es nur bei der Version **Kacheln** und nur bei den **Indikatoren**.
- Auf dem EU-Panel und dem US-Panel quer gilt es für die obere Reihe (Indikator 1 bis 5); die beiden Symbole links
  und rechts neben der Uhr bleiben groß. Auf dem US-Panel hochkant gilt es für alle 8 Indikatoren.
- Hat **ein** Indikator der Reihe das Häkchen, rücken **alle** Symbole dieser Reihe nach oben – auch die ohne Text.
  So stehen die Symbole immer auf einer Höhe.
- Platz ist wenig: Auf dem EU-Panel passen etwa 8 bis 9 Zeichen, auf dem US-Panel hochkant etwa 5 bis 6. Der Rest wird
  abgeschnitten – kurze Texte und Einheiten wählen.
- Das Panel braucht die **TFT ab 6.4.0**. Eine ältere TFT zeigt einfach weiter das große Symbol.

So sieht es im Web-Panel aus:

| Querformat mit Text (Indikator 3 ohne Häkchen) | Querformat ohne Text |
|---|---|
| ![Web-Panel quer: obere Reihe mit Symbolen oben und Text darunter, das Blitz-Symbol ohne Text, die Symbole neben der Uhr groß](web-quer-mit-text.png) | ![Web-Panel quer: alle Symbole groß, kein Text](web-quer-ohne-text.png) |

Mit eigenen Texten (von links): eigener Wert, Fenster zu ohne „Text bei falsch“ (Zeile leer), fester Text „Außen“,
Inhalt eines Text-Datenpunkts (auf 14 Byte gekürzt), Wert eines anderen Zahlen-Datenpunkts:

![Web-Panel quer: 21,5°C, Fenster ohne Text, Außen, Waschmas…, 49%](web-quer-eigener-text.png)

![Web-Panel Smartphone quer: die obere Reihe mit Text](web-l-mit-text.png)

![Web-Panel hochkant: alle 8 Indikatoren mit Text](web-hoch-mit-text.png)

So sieht es am Panel aus (Mock-up):

| EU | US hochkant |
|---|---|
| ![Mock-up EU: obere Reihe mit Text unter den Symbolen](mockup-panel-eu.png) | ![Mock-up US hochkant: Symbole mit Text](mockup-panel-us-p.png) |

## Prüftabelle

| Bild | Szenario | Was Tim prüfen soll |
|---|---|---|
| `admin-indikator-text-option.png` | Screensaver `ansicht_kacheln` (Kacheln), Indikator 1 (Temperatur), Feld Text leer | Häkchen mit Hinweis und Hilfe-?, darunter das Feld „Text (leer = Wert des Datenpunkts)“ mit „...“-Knopf; Wertfelder (Einheit, Faktor, Nachkommastellen) sichtbar; Vorschau `23.5 °C` |
| `admin-indikator-text-zahl-datenpunkt.png` | Indikator 5: Datenpunkt `…ansicht.temp`, Feld Text = `0_userdata.0.ansicht.hum`, Einheit leer, 0 Nachkommastellen | Abschnitt Wert sichtbar, Einheit-Platzhalter `%` (aus dem Feuchte-Datenpunkt), Vorschau `23 %` |
| `web-quer-eigener-text.png` | Web-Panel eu (`ansicht_quer`): 1 eigener Wert, 2 Fenster `false` ohne „Text bei falsch“, 3 fester Text „Außen“, 4 ID des Text-Datenpunkts, 5 ID des Feuchte-Datenpunkts (48,6 → `49%`) | Text 2 leer (kein `false`), 3 `Außen`, 4 `Waschmaschine ` auf 14 Byte gekürzt und am Rand abgeschnitten, 5 `49%` |
| `web-quer-mit-text.png` | Web-Panel eu, 7 Indikatoren, alle außer 3 mit Häkchen | f1–f5 Symbol oben, Text darunter; f3 (Blitz) oben ohne Text; f6/f7 neben der Uhr groß; „Wäschetrockner läuft“ auf 14 Byte gekürzt, am Rand abgeschnitten |
| `web-quer-ohne-text.png` | Web-Panel eu, gleiche Indikatoren ohne Häkchen | Ansicht wie bisher (Maske 0) |
| `web-l-mit-text.png` | Web-Panel web-l (Bit 2048) | obere Reihe mit Text, Indikator 8 groß |
| `web-hoch-mit-text.png` | Web-Panel web-p, alle 8 mit Häkchen außer 3 | alle 8 Plätze im Textlayout, Schrift größer |
| `mockup-panel-eu.png` | Mock-up der HMI, EU-Layout (auch us-l) | Aussehen am Panel |
| `mockup-panel-us-p.png` | Mock-up der HMI, us-p | Aussehen am Panel |
