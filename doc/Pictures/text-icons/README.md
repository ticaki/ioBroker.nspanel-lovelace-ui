# Icons und Schrift in Überschriften

## Icon in die Überschrift tippen

In der Seitenkonfiguration steht über jeder Seite das Feld **Überschrift**. Tippe dort `${icon:` gefolgt vom
Namen eines Icons und schließe mit `}` – zum Beispiel `${icon:water} Pool`. Sobald die Klammer zu ist, steht an
dieser Stelle das Icon, und du schreibst einfach weiter. Die Namen findest du im Tab **Symbolübersicht**. Ein Name,
den es nicht gibt, bleibt als Text stehen.

| 1. Eintippen – kurz vor der schließenden Klammer | 2. Nach `}` und „ Wasser“ – das Icon steht im Feld |
|---|---|
| ![Feld Überschrift mit dem getippten Text „${icon:water“, die Klammer fehlt noch; daneben Schrift „Icons“](admin-ueberschrift-icon-eingabe.png) | ![Feld Überschrift mit Wassertropfen-Icon und „Wasser“, daneben Schrift „Icons“](admin-ueberschrift-icon-umgewandelt.png) |

Das klappt genauso

- beim **Thermostat mit Heizkreisen** (Thermo2) im Namen eines Heizkreises – ein Klick auf die Überschrift in der
  Vorschau öffnet ihn:

  ![Heizkreis-Dialog: Überschrift „Bad“ mit Heizkörper-Icon](admin-thermo2-heizkreis-name.png)

- beim **Mediaplayer** im Dialog **Player** im Feld **Überschrift**:

  ![Player-Dialog: Überschrift „Küche“ mit Noten-Icon, daneben Schrift „Icons“](admin-media-player.png)

- bei den **Benachrichtigungen des Bildschirmschoners** in Überschrift-Präfix, Überschrift und Überschrift-Einheit.
  Die Vorschau zeigt sofort, wie die Schlagzeile aussieht:

  ![Benachrichtigung: Warn-Icon im Präfix, Waschmaschinen-Icon in der Überschrift, Vorschau darüber](admin-schlagzeile-vorschau.png)

  In der Liste der Benachrichtigungen erscheint das Icon ebenso:

  ![Liste der Benachrichtigungen mit „Wäsche fertig“ und Icon](admin-schlagzeile-liste.png)

## Die Schrift wählen

Neben der Überschrift steht die kleine Auswahl **Schrift**. Das Fragezeichen daneben führt zur Erklärung in der
Dokumentation.

![Auswahl Schrift aufgeklappt: Standard, Icons, Alle Zeichen](admin-schrift-auswahl.png)

| Schrift | Was du bekommst |
|---|---|
| **Standard** | Die Schrift, die die Seite schon immer hatte. Auf den meisten Seiten zeigt sie **keine** Icons. |
| **Icons** | Icons werden angezeigt. Dafür kennt diese Schrift nur „Latin-1“: deutsche Umlaute, `ß` und `°` gehen, aber **kein `€`, kein Kyrillisch und keine polnischen Sonderbuchstaben** – solche Zeichen fehlen dann einfach. |
| **Alle Zeichen** | Alle Buchstaben gehen (auch Kyrillisch, Polnisch; `€` außer auf us-p), dafür **keine** Icons. |

Willst du ein Icon in der Überschrift sehen, wähle also **Icons**.

Beim Thermostat mit Heizkreisen steht die Auswahl in der Zeile der Heizkreis-Reiter und gilt für alle Heizkreise der
Seite, beim Mediaplayer im Dialog **Player** neben der Überschrift.

![Thermo2: Reiter „Bad“ und „Küche“ mit Icons, rechts Schrift „Icons“, darunter die Vorschau](admin-thermo2.png)

**Wichtig:** Die Schriftwahl braucht am Panel die **TFT ab Version 6.4.0**. Eine ältere TFT zeigt am Ende der
Überschrift zwei fremde Zeichen (`¬1` oder `¬2`) – dann **Standard** wählen oder die TFT aktualisieren.

So sieht es am Panel aus (Bilder aus dem Nextion-Simulator):

| Schrift „Icons“ | Schrift „Standard“ – das Icon fehlt |
|---|---|
| ![Panel: Überschrift „Test“ mit Wassertropfen](panel-ueberschrift-icons.png) | ![Panel: Überschrift „Icon ohne Suffix“ ohne Icon](panel-ueberschrift-standard.png) |

Und so im Web-Panel:

| Schrift „Icons“ | Schrift „Standard“ |
|---|---|
| ![Web-Panel: Überschrift mit Wassertropfen und „Wasser“](web-ueberschrift-icons.png) | ![Web-Panel: Überschrift „Pool“, das Icon fehlt wie am Panel](web-ueberschrift-standard.png) |

## Überschrift aus einem Datenpunkt

Statt eines festen Textes kann die Überschrift auch aus einem Datenpunkt kommen. Klicke auf **…** neben dem Feld und
wähle den Datenpunkt aus – oder trage seine ID direkt ein. Das Panel zeigt dann den aktuellen Wert des Datenpunkts
als Überschrift.

![Überschrift-Feld mit der ID 0_userdata.0.textico.headline](admin-ueberschrift-datenpunkt.png)

![Auswahl des Datenpunkts](admin-datenpunkt-auswahl.png)

![Web-Panel: Überschrift „Aus Datenpunkt“](web-ueberschrift-datenpunkt.png)

## Icons in Benachrichtigungen und in der Schlagzeile

Auch in Meldungen, die ein Skript schickt, kannst du `${icon:name}` schreiben:

**`${icon:…}` im Skript:** In normalen Anführungszeichen (`'…'` oder `"…"`) steht der Ausdruck einfach so, z. B. `headline: 'Haustür ${icon:doorbell}'`. In einem Template-Literal (Backticks) wertet JavaScript `${…}` selbst aus – dort das `$` mit Backslash maskieren: `` headline: `Haustür \${icon:doorbell} – ${zeit}` `` (`${zeit}` setzt JavaScript ein, `\${icon:doorbell}` bleibt für den Adapter stehen).

- **Popup-Meldung** (`sendTo` mit `setPopupNotification` oder die Datenpunkte unter `cmd.pagePopup`): in Überschrift,
  Text und Knopfbeschriftungen. Für ein Icon in der Überschrift `headlineFont: 1` mitgeben (TFT ab 6.4.0), für ein
  Icon im Text eine Textgröße, die Icons kann (z. B. `textSize: 3`). Wo die Schrift keine Icons hat, lässt der
  Adapter das Icon weg und schreibt eine Warnung ins Log.

  | Web-Panel | Panel (Simulator) |
  |---|---|
  | ![Popup „Haustür“ mit Türklingel-Icon, Text „Klingel“ mit Glocke, zweite Zeile](web-popup-icons.png) | ![Popup mit Icon in der Überschrift](panel-popup-ueberschrift-icon.png) |

- **Großes Popup** (`largeIcon: true`): Icons im Text.

  ![Großes Popup mit Waschmaschine, Text „Wäsche … fertig“ mit Icon](web-popup-gross.png)

- **Schlagzeile des Bildschirmschoners** (`cmd.screenSaver.headingNotification` oder `sendTo` mit
  `screensaverNotify`): in der Überschrift. Eigene Zeilenumbrüche im Text setzt du aus einem Skript mit `\n`, im
  Objektbrowser mit `/r/n`.

  ![Schlagzeile „Achtung“ mit Warn-Icon und zwei Textzeilen](web-schlagzeile-icon-umbruch.png)

## Prüftabelle

| Bild | Szenario | Was Tim prüfen soll |
|---|---|---|
| `admin-ueberschrift-icon-eingabe.png` | Seite `an_icons`, `${icon:water` getippt, Klammer noch offen | Text steht noch unverändert im Feld, Cursor am Ende |
| `admin-ueberschrift-icon-umgewandelt.png` | Seite `an_icons`, nach `} Wasser`, Schrift „Icons“ | Icon im Feld sichtbar (kein Kästchen), Auswahl kompakt rechts neben dem Feld, Hilfe-? neben „Schrift“ |
| `admin-schrift-auswahl.png` | Auswahl Schrift aufgeklappt | Drei Einträge Standard / Icons / Alle Zeichen, deutsche Texte |
| `admin-thermo2.png` | cardThermo2 mit zwei Heizkreisen, Namen mit Icons, Schrift „Icons“ | Icons in den Reitern (seit diesem Stand, vorher Kästchen), Auswahl in der Reiterzeile, Vorschau-Überschrift mit Icon |
| `admin-thermo2-heizkreis-name.png` | Heizkreis-Dialog, Feld Überschrift | Icon vor „Bad“ im Eingabefeld |
| `admin-media-player.png` | cardMedia, Dialog Player | Icon vor „Küche“, Schrift-Auswahl neben dem Feld |
| `admin-schlagzeile-vorschau.png` | Benachrichtigung, `${icon:alert}` ins Präfix getippt | Präfix zeigt das Icon, Cursor dahinter, Vorschau mit beiden Icons |
| `admin-schlagzeile-liste.png` | Liste der Benachrichtigungen ohne Beschreibung | Überschrift mit Icon statt Kästchen (seit diesem Stand) |
| `admin-ueberschrift-datenpunkt.png` | Menü-Seite `tx_state`, ID als Überschrift | ID steht im Feld, „…“-Knopf daneben |
| `admin-datenpunkt-auswahl.png` | „…“ geklickt | Objektauswahl mit dem gewählten Datenpunkt markiert |
| `web-ueberschrift-icons.png` | Web-Panel eu, cardGrid, Schrift „Icons“ (`…¬1`) | Icon sichtbar, kein `¬1` |
| `web-ueberschrift-standard.png` | Web-Panel eu, cardGrid, Schrift „Standard“ | Icon fehlt (wie am Display mit Font 2) |
| `web-ueberschrift-datenpunkt.png` | Web-Panel, Überschrift aus Datenpunkt | Wert „Aus Datenpunkt“ als Überschrift |
| `web-popup-icons.png` | `sendTo setPopupNotification` mit `headlineFont: 1`, `textSize: 3`, `\n` im Text | Icons in Überschrift und Text, zwei Zeilen ohne Leerzeile |
| `web-popup-gross.png` | `largeIcon: true`, Icon im Text | Icon mitten im Text |
| `web-schlagzeile-icon-umbruch.png` | `headingNotification` mit `${icon:alert}`, Text mit `\n` | Icon in der Überschrift, Text in zwei Zeilen |
| `panel-ueberschrift-icons.png` | Nextion-Simulator, TFT 6.4.0, `¬1` | Icon sichtbar, Suffix unsichtbar |
| `panel-ueberschrift-standard.png` | Nextion-Simulator, Icon ohne Suffix | Icon fehlt |
| `panel-popup-ueberschrift-icon.png` | Nextion-Simulator, popupNotify mit `¬1` | Icon in der Popup-Überschrift |
