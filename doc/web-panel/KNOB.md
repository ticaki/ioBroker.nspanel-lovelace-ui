# Web-Panel: Modell `knob`

Browser-Zwilling des Sonoff NSKnob: rundes Display 240 × 240, kein Touch, Drehgeber mit Taste. Er zeigt und
bedient sich wie das Gerät und spricht dieselben Nachrichten und Ereignisse, so lässt sich ein Knob-Panel ohne
Hardware testen.

Ein Zwilling ist ein gewöhnliches Web-Panel (`kind: 'web'` oder Klon) mit `model: 'knob'`. Bis zum `hello` ist
alles wie bei jedem Web-Panel, auch Frames, `ack` und `event,renderCurrentPage,<pageType>` (ohne Prüfsumme).
Danach übernimmt ein eigener Zweig: Er benutzt weder `PanelStore` noch die Karten der anderen Modelle.

![Übersicht](../Pictures/nsknob/web/pages.png)

## Bedienung

![Im Browser](../Pictures/nsknob/web/browser.png)

| Eingabe | Maus | Tastatur | Knöpfe unter dem Display |
|---|---|---|---|
| ein Schritt des Drehgebers | Mausrad, eine Stufe | Pfeil links / rechts | ↺ ↻, gehalten dreht weiter |
| Klick, Doppelklick | linke Taste | Leertaste | ● |
| langes Drücken (0,6 s) | halten | Leertaste halten oder Rücktaste | ● halten |

- Auf dem Display lässt sich nichts antippen, ein Klick irgendwo auf dem Display ist ein Druck auf den Knopf.
- 3 Schritte je Platz in Ring, Menü, Buttons und Listen, 2 je Seite. Werte: [die Anzeige folgt dem Rad](#die-anzeige-folgt-dem-rad),
  ein Schritt sind 6° der Anzeige.
- **Schritte in den letzten 300 ms vor einem Druck zählen nicht** (`slip.ts`, wie in der Firmware ab 0.0.25): Wer drückt,
  dreht leicht mit. Es gilt der Stand 0,3 s davor, überall: Ring, Listen, Diagramme, Popups, Meldungen, Seitenwahl,
  beide Bildschirmschoner, Tresor. Die Auswahl springt dorthin zurück, ein noch nicht gesendeter Wert wird
  zurückgenommen. Was schon hinaus ist, bleibt: Helligkeit, Lautstärke, Lüfter, Regler und Analoguhr senden den ersten
  Schritt sofort, ohne Seitenliste auch das Blättern. Vor dem Druck also kurz anhalten. Auf einer abgedunkelten Seite
  weckt ein Schritt mit sofortigem Druck nur, im Bildschirmschoner trägt der Druck dann die 1.
- Nach einem Druck gilt erst der zweite Schritt als Drehen: Ein einzelner bei gedrücktem Knopf stellt keinen Wert und
  bricht den Druck nicht ab, der zweite schon.
- Gezeichnet wird in den Koordinaten des Displays (240 × 240), aber in der Auflösung des Bildschirms, höchstens
  720 CSS-Pixel groß. Punkt für Punkt vergrößert sähe es aus wie ein Mosaik, am Gerät sieht niemand die Bildpunkte.
- Ohne Verbindung verfallen alle Eingaben.

## Was er versteht

| Nachricht | Darstellung |
|---|---|
| `pageType~pageStartup` | Startanimation, danach drei Texte zu je 0,75 s |
| `screensaver5` mit `weatherUpdate`, `time`, `date`, `statusUpdate` (Feld 7) | Bild mit Uhr und Wert des Favoriten, Ring aus Zenitsymbol (Platz 0, ohne Eintrag eine Uhr), 5 Einträgen, 7 Indikatoren |
| dasselbe mit `knobCfg` Feld 7 = `1` | [Analoguhr](#analoguhr): großes Bild, Zeiger, Datumsfenster, im Rand der Wert des Zenitsymbols |
| `notify` | Schlagzeile, nur auf dem Bildschirmschoner |
| `cardGrid`, `cardGrid2`, `cardGrid3` | Ring, bis 8 Einträge geschlossen |
| `cardEntities`, `cardSchedule` | [Liste](#listen): Walze oder gespiegelte Ellipse, bis 48 Einträge in mehreren Nachrichten |
| `cardThermo2` | Thermostat |
| `cardMedia` | [Mediaplayer](#mediaplayer): Cover, Titel, Lautstärke, Optionen im Bogen |
| `cardChart`, `cardLChart`, `cardPChart` | [Diagramme](#diagramme): Balken, Linie und Torte um ein Mittelfeld, sie drehen mit dem Rad |
| `cardAlarm` (Alarm und Unlock) | [Tresor](#alarm-und-unlock-tresor): Zahlenkranz, Code mit Drehen und Drücken |
| `cardQR` | [QR-Seite](#qr-seite): Code auf hellem Grund, ein Druck zeigt Netzname, Passwort oder Schalter einzeln |
| alle übrigen Karten, auch `cardThermo` | Ersatzseite, man kann nur weiterblättern |
| `popupLight` | Licht |
| `popupShutter`, `popupShutter2` | Rollladen |
| `popupTimer`, `popupFan`, `popupSlider` | Timer, Lüfter, bis zu drei Regler |
| `popupInSel` mit `entityUpdateDetail2` | [Auswahl-Popup](#auswahl-popup): Walze aus Texten, Haken am aktiven Eintrag |
| `popupThermo` | gibt es am Knob nicht: kurzer Hinweis, dann `bExit` |
| `popupNotify` | Meldung im Stil der Schlagzeile, ein Icon steht darüber, Buttons unten |
| `popupNotify3` | große Meldung: Icon in der Mitte, gebogener Text, Buttons mit Icons oben |
| `popupNotify4` | Signal: Vollfläche in `color1`, mit `blink` = `1` jede Sekunde im Wechsel mit Schwarz (mit Icon) oder `color2` (ohne Icon). Kein Text, keine Buttons, kein Zeitlimit, ein kurzer Druck sendet `notifyAction,button3`, ein langer schließt ohne Antwort (`bExit`). Felder: `entityUpdateDetail~<id>~<blink>~<color1>~<color2>~<icon>`, `color2` ist mit Icon dessen Farbe. Das Gerät stellt dafür 90 % Helligkeit ein, der Zwilling zeigt volle Helligkeit |
| `pageList` | [Seitenliste](#seitenliste-und-lokales-blättern): die Seiten der Ebene, der Knob blättert darin selbst |
| `knobCfg`, `timeout`, `dimmode` | Einstellungen, Abdunkeln |

![Popups und Meldungen](../Pictures/nsknob/web/popups.png)

### Rollladen, Timer, Lüfter, Regler

![Rollladen, Timer, Lüfter und Regler](../Pictures/nsknob/web/controls.png)

| Popup | öffnet | Drehen | Klick |
|---|---|---|---|
| Rollladen | Klick | wählt Auf, Stopp, Zu, Zusatztasten, Position, Lamellen | löst aus. „Position“ und „Lamellen“ öffnen das Stellen: Drehen verschiebt nur das Ziel (der Bogen folgt dem Rad, das Ziel steht auf dem 5-%-Raster), erst der nächste Klick sendet. Langes Drücken oder 10 s Ruhe verwerfen |
| Timer | Klick | Minuten, 1 je Schritt (eine Umdrehung = 60 Minuten). Läuft er: wählt die Optionen | Optionen in der Reihenfolge Start, Pause, Fertig, Abbrechen, die erste ist vorgewählt. „Zeit“ stellt Minuten und Sekunden |
| Lüfter | Doppelklick | Stufe: der Bogen folgt dem Rad (270° für 0 bis zur höchsten Stufe), unter 1 aus, ab 11 Stufen auf dem 5er-Raster | Optionen: An/Aus, jede Betriebsart |
| Regler | Doppelklick | Wert: der Bogen folgt dem Rad (270° für den ganzen Bereich), auf dem Raster der Schrittweite, nur ganze Zahlen | bei mehreren: Regler wählen |
| Auswahl | Klick auf einen Eintrag vom Typ `input_sel`, im Ring wie in der Liste | wählt einen Eintrag | wählt und schließt |

- Vorgewählt ist beim Rollladen der weitere Weg: bis 50 % offen „Auf“, ab 51 % „Zu“. Ohne Position (z. B. ein Schloss)
  ist es immer die untere Taste „Zu“. Fehlt sie oder ist sie gesperrt: „Stopp“, sonst „Auf“.
- Nach einem Druck auf „Auf“ oder „Zu“ läuft die Auswahl von selbst auf „Stopp“, der zweite Druck hält an. Bei den
  Lamellentasten und den Zusatztasten springt nichts.
- Fährt der Rollladen schon, läuft die Auswahl ebenfalls auf „Stopp“: wenn sich die Position im frisch geöffneten Popup
  ändert, bevor jemand gedreht oder gedrückt hat, und wenn dasselbe Popup binnen 3 s nach einer Änderung wieder
  geöffnet wird. Ein anderer Wert beim Öffnen allein sagt nichts, er kann Stunden alt sein.
- Alle Werte stellen in der Vorgabe so, dass [die Anzeige dem Rad folgt](#die-anzeige-folgt-dem-rad): 30° am Rad sind
  30° am Bogen, wie schnell man auch dreht. Erst mit der [Dreh-Beschleunigung](#dreh-beschleunigung) ist ein Schritt
  eine Stufe und schnelles Drehen macht größere Schritte.

![Vorwahl und „Stopp“](../Pictures/nsknob/web/shutter-select.png)
- Das Bild folgt der Position. Ob Rollladen, Markise oder Rolltor, entscheidet nur das Icon des Eintrags
  (`knobCoverKind`), bei `popupShutter` auch Feld 5. Die Icons der Zusatztasten zählen nicht. Jalousie, Vorhang und
  Fenster sehen vorerst aus wie ein Rollladen. Eine andere Art als Rollladen gilt, bis das Popup schließt.
- „Schließen“ liegt einen Platz gegen den Uhrzeigersinn neben der Vorwahl. Langes Drücken geht eine Ebene zurück.
- Eine gerade benutzte Option, die der Adapter danach sperrt, bleibt grau oben stehen. Nichts rutscht unter dem Finger nach.

- Rollladen und Timer haben nur den oberen Bogen der Metallbahn mit drei Optionen, darunter ist die Fläche frei für Bild
  und Zeit. Licht, Lüfter und Regler behalten die ganze Bahn.
- Der Bogen ist, von der Mitte aus gesehen, bis 45° neben oben voll da und bei 70° verschwunden. Symbole und Texte
  blenden mit demselben Verlauf aus. Winkel: `ARCH_FADE` in `popupDrawing.ts`, dort stehen auch die übrigen Maße.
- Das Metall hat den Ton der Fläche darunter (`ARCH_STYLE` = `tinted` in `popupDrawing.ts`, Entwurf A2), nur Licht und
  Schatten der Bahn liegen darüber, der Glanz mit 35 % der Farbe des Popups. So wirken Metall und Fläche wie aus einem
  Material. Das gilt für den Bogen und für den ganzen Ring von Licht, Lüfter und Regler.
- Die Linie an der Innenkante des Bogens läuft bis zum Rand durch (`ARCH_LINE` in `popupDrawing.ts`, Geometrie in
  `buildArchLine` in `mount.ts`, dieselbe wie in der Firmware). Sie folgt der Fuge bis 50° neben oben. `2` (Vorgabe):
  Kreisbogen mit Radius 14 bis in die Waagerechte, dann gerade zum Rand. `1`: Schwung, der bei 80° in die Kante
  mündet. `0`: keine durchlaufende Linie, die Fuge läuft mit dem Metall aus.
- Bei `1` und `2` steht unter der Linie kein Metall, und Symbole und Texte der Optionen sind an ihr hart abgeschnitten.
  Oberhalb laufen sie weiter nach dem Winkel aus.

- Die kleinen Beschriftungen am Ring überdecken sich nicht (`ringFields` in `text.ts`, wie in der Firmware): Jede hat
  ihre Zeile zwischen Mittelfeld und Rand, unter dem Mittelfeld die ganze Zeile. Gegen eine andere Beschriftung auf
  gleicher Höhe (Zeilenabstand unter 13 px) endet ihr Feld 2 px vor der Mitte zwischen den beiden Symbolen. Zu langer
  Text wird dort hart abgeschnitten, höchstens 66 px breit, im Bildschirmschoner 56.

![Ring mit 7 Einträgen: Die beiden unteren teilen sich die Zeile](../Pictures/nsknob/web/ring-7.png)

![Linie am Bogen: 0, 1 und 2](../Pictures/nsknob/web/line.png)

![Licht, Lüfter, Regler](../Pictures/nsknob/web/ring-a2.png)

![Rollladen, Markise, Rolltor](../Pictures/nsknob/web/covers3.png)

![Timer](../Pictures/nsknob/web/timer3.png)

**„Fertig um“:** Unter dem Namen des Timers stehen das Symbol `clock-check-outline` und die Uhrzeit des Zwillings plus
Restzeit, auf die Minute gerundet. Nur bei einem sicheren Countdown: Der Timer läuft (Feld 7 nicht `1`, nicht
abgelaufen) und er wurde hier gestartet oder die Restzeit kam zweimal nacheinander kleiner. Eine größere Restzeit oder
Feld 7 = `1` setzt das zurück, also nie bei einer Stoppuhr und nie beim Wecker. Ohne Uhrzeit der Form `HH:MM`
(24 Stunden, nicht mit AM/PM) steht nichts da. Das Ende bleibt stehen, solange die neue Rechnung höchstens eine Minute
abweicht.

### Popup oder Seite

Was der Zwilling nach dem Typ des Eintrags selbst öffnet, ist ein Popup. Was der Adapter mit `pageType~popupLight…`
oder `pageType~popupTimer` öffnet, ist eine **Seite**. Ausnahme: Ist die Zahl vor dem `?` der ID dieselbe wie bei den
Indikatoren des Bildschirmschoners, ist es das Popup eines Indikators. Den Inhalt fordert er immer mit
`pageOpenDetail` an.

| | Popup | Seite |
|---|---|---|
| nach `timeout` | schließt mit `bExit` | `sleepReached,<seite>`; mit „Bildschirmschoner nur von Hand“ bleibt sie stehen und wird gedimmt |
| langes Drücken auf der obersten Ebene | `bExit`, der Eintrag bleibt gewählt | `bExit`. Sie bleibt stehen, bis die vorige Seite da ist, die erscheint in der Seitenwahl |
| der Inhalt bleibt aus | schließt nach 2 s | fragt alle 2 s erneut |

Ein laufender Timer hält Popup und Seite offen und hell, denn wie in der HMI startet jede Nachricht des Timers
`timeout` neu. Der Ablauf weckt nichts: Ein gedimmtes Display bleibt dunkel, und weil der Adapter danach schweigt,
läuft `timeout` ab.

**Bild des Favoriten:** Geladen wird `<bildbasis><kennung>.rgb` aus `knobCfg`, geprüft auf Größe, Kopf und
Prüfsumme, immer vom eigenen Server (`/knobimg/`). Fehlt das Bild, zeigt der Zwilling das Symbol des Favoriten groß.
Der Entwicklungsserver (`npm start`) liefert unter `/knobimg/` die Wetterfotos aus `templates/knob/148/` (Ring) und
`templates/knob/197/` (Analoguhr), dekodiert wie im Adapter.

**Texte** kommen aus `knobCfg`. Nur die Texte der Startanimation, die drei Texte danach („Verbunden!“,
„Warmdrehen …“, „Los geht's!“) und die Bedienhilfe stehen im Zwilling: deutsch, englisch nur, wenn der Adapter
englische Texte schickt. Die Sprache des Browsers zählt nicht.

**Quittung:** Der `ack`-Frame geht sofort hinaus, `event,renderCurrentPage,…` erst mit dem gezeichneten Bild,
spätestens nach 300 ms (ein Browser im Hintergrund zeichnet nicht).

**Helligkeit:** Abgedunkelt wird wie beim Bildschirmschoner der anderen Web-Panels, ab Standby-Helligkeit 1 aber nur
so weit, dass man noch etwas lesen kann. Nur 0 ist dunkel.

## Analoguhr

Der zweite Bildschirmschoner des Knob (Firmware ab 0.0.16). Der Ring bleibt die Vorgabe und unverändert. Gewählt wird
je Panel im Admin bei den Knob-Einstellungen („Bildschirmschoner: Ring mit Einträgen / Analoguhr“), der Knob erfährt es
mit `knobCfg` Feld 7. Die Seitenart bleibt `screensaver5`, nur die Darstellung wechselt.

| Zahl in Ruhe | Zahl beim Stellen | Schalter aus | Schalter an | helles Bild | dunkles Bild |
|---|---|---|---|---|---|
| ![Zahl](../Pictures/nsknob/web/analog-zahl-ruhe.png) | ![Stellen](../Pictures/nsknob/web/analog-zahl-stellen.png) | ![aus](../Pictures/nsknob/web/analog-schalter-aus.png) | ![an](../Pictures/nsknob/web/analog-schalter-an.png) | ![hell](../Pictures/nsknob/web/analog-bild-hell.png) | ![dunkel](../Pictures/nsknob/web/analog-bild-dunkel.png) |

- **Aufbau:** Wetterbild 197 × 197 (Kennung `w197-…` / `u197-…`, über `/knobimg/`) im Kreis, darum ein Rand von 14 px
  in einer Farbe aus dem Bild. Stunden- und Minutenzeiger ohne Sekunde, bei 3 Uhr das Datumsfenster (`weatherUpdate`
  Feld 96), bei 9 Uhr der Wert des Favoriten. Liegt ein Zeiger über einem der beiden Felder, rückt es nach oben oder
  unten. „Unten“ und Indikatoren zeigt die Analoguhr nicht.
- **Wetterbilder der Analoguhr:** 21 Fotos, im Paket als JPEG 197 × 197 unter `templates/knob/197/<name>.jpg`
  (zusammen rund 270 kB). Der Adapter wandelt sie beim Start in das Bildformat des Knob (`knob-photo.ts`) und liefert
  sie wie bisher als `w197-<name>-<8 Hex>.rgb`. Rand-, Zeiger- und Schriftfarbe misst die Uhr am Bild selbst. Für das
  Symbol `weather-tornado` (der Adapter zeigt es auch bei gefährlichem Wind) gibt es das Bild `sturm`. Die beiden
  Nachtbilder (klare Nacht, teilweise bewölkte Nacht) gibt es mit Sichel und mit Vollmond: Der Adapter rechnet die
  Mondphase aus dem Datum und nimmt den Vollmond, solange mindestens die Hälfte des Monds beleuchtet ist (`knobFullMoon`).
  Neu bauen: `node tools/build-knob-photos.mjs <Ordner mit den Rohbildern>`. Dasselbe Werkzeug schneidet aus
  denselben Fotos die Fassung für den Ring (148 × 132, `templates/knob/148/<name>.jpg`, Kennung `w-<name>-<8 Hex>`).
  Ihr Ausschnitt ist je Motiv so gewählt, dass Sonne, Mond oder Blitz über der Uhrzeit steht (`RING_PARTS`).
  Wetterbilder erzeugt mit Juggernaut XL (Ragnarok) von RunDiffusion/KandooAI.

| sonnig | Sturm | klare Nacht, Vollmond |
|---|---|---|
| ![sonnig](../Pictures/nsknob/web/analog-foto-sonnig.png) | ![Sturm](../Pictures/nsknob/web/analog-foto-sturm.png) | ![Nacht](../Pictures/nsknob/web/analog-foto-nacht-vollmond.png) |

- **Zenitsymbol:** Symbol oben im Rand, darunter eine Lasche mit seinem Text. Ist sein Datenpunkt eine Zahl
  (`weatherUpdate` Feld 88 `number`), zeigt der Rand einen glatten Wertbogen, bei einem Schalter (`boolean`) zwei
  Bogenstücke rechts („an“) und links („aus“), von denen eines leuchtet. Umschalten blendet in 0,35 s über, ebenso
  der Wechsel der Art (Zahl, Schalter, nur Text, kein Zenitsymbol). Ohne Zenitsymbol steht oben die 12-Uhr-Marke,
  der Rand ist leer.
- **Drehen:** Am Zenitsymbol wählt man im Admin „Drehen: nur Dreh-State / Datenpunkt stellen“ (nur bei der
  Analoguhr, im Ring ist das Zenitsymbol der Ausgang aus dem Schoner).
  - „Datenpunkt stellen“ (Feld 92 über 0): Der Knob greift vor und meldet `event,rotate,<±n>,<wert>`, die erste Raste
    sofort, danach höchstens alle 250 ms. Zahl: [der Wertbogen folgt dem Rad](#die-anzeige-folgt-dem-rad) (332° für
    den ganzen Bereich, also rund 55 Rasten), gezeigt und gemeldet wird der nächste Wert auf dem Raster der
    Schrittweite (aus dem Datenpunkt, sonst 1 % des Bereichs), am Anschlag ist Schluss. Eine Raste, die den
    gerundeten Wert nicht ändert, meldet nur `event,rotate,<±n>` ohne Wert. Mit der Dreh-Beschleunigung: eine Stufe
    je Raste, zuerst aufs Raster. Schalter: rechts an, links aus. 2,5 s nach der letzten eigenen Raste gilt wieder,
    was der Adapter schickt.
  - „nur Dreh-State“ (Feld 92 = 0): Der Rand zeigt den Wert, gemeldet wird `event,rotate,<±n>` ohne Wert wie beim
    Ring, ein eigenes Skript an `buttons.rotate` macht etwas daraus.
  - Beim Drehen erscheint unten eine Tafel mit Name und Wert, 1,5 s nach der letzten Raste verschwindet sie.
- **Drücken** verlässt den Schoner wie beim Ring (`bExit` mit Zähler), ein noch nicht gemeldeter Wert geht vorher
  hinaus. Eine einzelne Raste bei gedrücktem Knopf stellt nichts.
- **Kontrast:** Zeiger, Marken und Datumsfenster sind dunkel oder hell nach der mittleren Helligkeit der Bildmitte,
  die Temperatur nach dem Grund unter ihr, notfalls mit einem weichen Schleier. Bogen und Symbol werden gegen den Rand
  aufgehellt oder abgedunkelt. Gemessen wird in den Bildpunkten der geladenen Datei (`dial.ts`), nie im Canvas.
- **„Uhr blinkt“** (`statusUpdate` Feld 7): Zeiger und Datumsfenster wechseln zwischen ihrer Farbe und Rot.
- **Schlagzeile:** darunter nur Bild und Rand, gedämpft, oben die kleine Digitaluhr. Drehen blättert und stellt nichts.
- **Umschalten im Betrieb:** Ein `knobCfg` mit anderem Feld 7 gilt auf einer Seite sofort, im Schoner ab dem
  nächsten `pageType~screensaver5`. Ein Bild in der Größe des anderen Schoners gilt als „kein Bild“: Dann steht die
  Uhr auf einer ruhigen Fläche im Ton des Favoriten. Wechselt der Schoner, während er zu sehen ist, bleibt das alte
  Bild stehen, bis das neue geladen ist (höchstens 0,8 s), dann blendet es in einem Zug über: Dazwischen steht nie
  der Schoner ohne Bild in anderen Farben da.

**English:** The analog clock is the second screensaver of the knob (firmware 0.0.16 or newer), the ring stays the
default. Choose it per panel in the admin next to the other knob settings ("Screensaver: ring with entries / analog
clock"). It shows the weather picture in full size with hour and minute hand, a date window and the value of the
favorite. The rim shows the value of the main icon: an arc for a number, two arc pieces for a switch. With "Turning:
set the datapoint" at the main icon the adapter writes its datapoint while you turn (number: step of the datapoint or
1 % of the range; switch: right = on, left = off); with "rotate state only" the knob only reports the steps in
`buttons.rotate`. Pressing leaves the screensaver. Entries "bottom" and indicators are not shown on the analog clock.
The weather pictures of the analog clock are photos; at night they show a crescent or, around the full moon, the full
moon. Weather pictures generated with Juggernaut XL (Ragnarok) by RunDiffusion/KandooAI.

## Nutzerbilder im Bildschirmschoner

Ring und Analoguhr können statt des Wetterbilds ein Bild von dir zeigen, auch eins, das sich ändert.

![Quer- und Hochformat auf beiden Bildschirmschonern](../Pictures/nsknob/web/nutzerbilder.png)

Im Admin: **Bildschirmschoner** öffnen, rechts bei **„Bild im Mittelfeld (Knob)“** die Quelle wählen. Die Wahl gilt für
diesen Bildschirmschoner, egal ob das Panel ihn als Ring oder als Analoguhr zeigt. Sollen zwei Knobs verschiedene
Bilder zeigen, bekommt jeder seinen eigenen Bildschirmschoner.

![Einstellung im Admin](../Pictures/nsknob/web/nutzerbilder-admin.png)

| Quelle | Beispiel | Wann kommt ein neues Bild? |
|---|---|---|
| **Eigenes Bild** | Datei im Browser hochladen | nie von selbst |
| **Feste Adresse (HTTP)** | `http://192.168.1.20/snapshot.jpg` | nur beim Öffnen des Bildschirmschoners |
| **Aus einem Datenpunkt**, Wert ist eine Adresse | `http://192.168.1.20/snapshot.jpg` | wenn sich die Adresse ändert und beim Öffnen |
| **Aus einem Datenpunkt**, Wert ist ein Pfad | `/0_userdata.0/bilder/tuer.jpg` oder `/opt/bilder/tuer.jpg` | bei jedem Schreiben, auch mit demselben Pfad, und beim Öffnen |
| **Aus einem Datenpunkt**, Wert ist Base64 | `data:image/jpeg;base64,/9j/4AAQ…` oder nur `/9j/4AAQ…` | bei jedem Schreiben und beim Öffnen |

Was im Datenpunkt steht, erkennt der Adapter selbst. Ein Pfad gilt zuerst in den Dateien von ioBroker (Admin, Reiter
„Dateien“), sonst im Dateisystem des Rechners, auf dem der Adapter läuft.

**Gut zu wissen**

- JPEG oder PNG, höchstens 8 MB und 12,5 Millionen Bildpunkte (keine Seite über 4096). Der Adapter schneidet mittig zu,
  das Bild füllt das Feld immer ganz.
- Höchstens alle 5 Sekunden ein neues Bild. Wird der Datenpunkt schneller geschrieben, gilt der letzte Stand.
- Ist ein neues Bild nicht erreichbar oder nicht lesbar, bleibt das letzte stehen. Gab es seit dem Start des Adapters
  noch keins, erscheint das Wetterbild. Der erste Fehler steht als Warnung im Log, alle weiteren nur im Debug-Log.
- Datenpunkte anderer Adapter müssen bestätigt geschrieben sein (`ack`), bei `0_userdata.0` und `alias.0` ist es egal.
- Name und Passwort in der Adresse (`http://name:passwort@kamera/bild.jpg`) gehen als Basic-Anmeldung. Ins Log und in den
  Export eines Panels kommen sie nicht.

**Beispiel-Skript** für den JavaScript-Adapter: Tür offen oder zu, je nachdem ein anderes Bild. Die beiden Bilder
liegen unter „Dateien“ in `0_userdata.0`, Ordner `bilder`. Der Datenpunkt `0_userdata.0.knob.bild` (Typ Zeichenkette) ist im
Bildschirmschoner ausgewählt.

```js
on({ id: '0_userdata.0.haustuer', change: 'ne' }, async () => {
    await sleep(100);
    const offen = getState('0_userdata.0.haustuer').val;
    if (offen) {
        setState('0_userdata.0.knob.bild', '/0_userdata.0/bilder/offen.jpg', true);
    } else {
        setState('0_userdata.0.knob.bild', '/0_userdata.0/bilder/zu.jpg', true);
    }
});
```

**Beispiel mit Base64:** Beim Klingeln kommt das Bild der Kamera auf den Knob.

```js
on({ id: '0_userdata.0.klingel', val: true }, async () => {
    await sleep(100);
    httpGet('http://192.168.1.20/snapshot.jpg', { responseType: 'arraybuffer' }, (err, response) => {
        if (err) {
            console.error(err);
            return;
        }
        setState('0_userdata.0.knob.bild', Buffer.from(response.data).toString('base64'), true);
    });
});
```

**Technik:** `src/lib/tools/knob-user-image.ts` holt das Bild, ein eigener Thread dekodiert es (`knob-picture.ts`), die
Kennung `u-<8 Hex>` / `u197-<8 Hex>` kommt aus dem Inhalt der fertigen Datei. Gleiches Bild, gleiche Kennung, kein neuer
Abruf. Bei einer Adresse fragt der Adapter mit `If-None-Match` / `If-Modified-Since`. Die Bilder liegen nur im Speicher
(das aktuelle und das davor). Der Zwilling lässt beim Wechsel das alte Nutzerbild stehen, bis das neue da ist, höchstens 1 s.

**English:** Both screensavers of the knob can show a picture of yours instead of the weather picture, also one that
changes. In the admin open the screensaver and choose the source at "Picture in the middle (knob)": a fixed address
(looked up only when the screensaver opens) or a datapoint whose value is an HTTP address, a path (files of ioBroker
like `/0_userdata.0/pictures/door.jpg`, otherwise the host) or the picture as Base64 - the adapter recognizes which.
Writing a path or Base64 shows the new picture at once, at most one every 5 seconds. JPEG or PNG, at most 8 MB. If a new
picture cannot be read the last one stays.

## Mediaplayer

Die Mediaseite `cardMedia` (Firmware ab 0.0.17, Schnittstelle in `10-mediaplayer.md` des Knob-Projekts). Der Knob
bekommt dieselbe Nachricht wie ein NSPanel, aber mit anderem Inhalt in einigen Feldern und vier Feldern mehr
(`src/lib/types/knob.ts`, `KNOB_MEDIA_FIELDS`): Überschrift = Name des Geräts (außer an der Seite steht ein eigener
Text), Titel und Interpret ganz und ohne angehängte Zeiten, kein Logo, dahinter Feld 59 Cover-Kennung, 60 Zustand,
61 Dauer und 62 Position in Sekunden. Immer 62 Felder.

| Ruhe, ohne Fokus | Lautstärke stellen | Auswahl | Auswahl, gedreht | Pause | kein Titel | „sofort auswählen“ |
|---|---|---|---|---|---|---|
| ![Ruhe](../Pictures/nsknob/web/media-ruhe.png) | ![Lautstärke](../Pictures/nsknob/web/media-lautstaerke.png) | ![Auswahl](../Pictures/nsknob/web/media-auswahl.png) | ![gedreht](../Pictures/nsknob/web/media-auswahl-gedreht.png) | ![Pause](../Pictures/nsknob/web/media-pause.png) | ![kein Titel](../Pictures/nsknob/web/media-kein-titel.png) | ![sofort](../Pictures/nsknob/web/media-sofort-lautstaerke.png) |

- **Ohne Fokus:** Cover als Kreis (112 px), oben der Name des Geräts, links und rechts die Zeiten, darunter Titel,
  Interpret und die Lautstärke. Keine Metallbahn, die Fläche hat den dunklen Ton der Akzentfarbe. Die Akzentfarbe ist
  die häufigste Farbe des Covers, gerechnet aus den Bildpunkten der geladenen Datei (jeder zweite, nur im Kreis), ohne
  Cover ein neutrales Blau.
- **Drehen ohne Fokus** stellt die Lautstärke: Skala oben am Rand, große Zahl auf dem abgedunkelten Cover, 4 s nach
  der letzten Raste ist beides wieder weg. [Die Skala folgt dem Rad](#die-anzeige-folgt-dem-rad): Sie ist 120° lang,
  eine Raste sind 5 %. Mit der [Dreh-Beschleunigung](#dreh-beschleunigung) 1 je Raste und schnell gedreht mehr.
  Kommt bei offener Skala ein anderer Wert vom Adapter, gleitet sie dorthin.
  Gemeldet wird `buttonPress2,media,volumeSlider,<0–100>`, die erste Raste sofort, danach höchstens alle 250 ms. 2,5 s
  nach der letzten eigenen Raste gilt wieder die Lautstärke des Adapters. Ein Player ohne Lautstärke (Feld 19 leer):
  Drehen bewirkt nichts, die dritte Zeile fehlt.
- **Ein Druck** holt den Bogen mit den Optionen (derselbe wie bei Rollladen und Timer), das Cover schrumpft auf 74 px.
  Lautstärke-Anzeige und Bogen stehen nie übereinander: Ist die Anzeige noch offen, blendet erst sie aus (0,08 s), dann
  kommt der Bogen. Umgekehrt (Option „Lautstärke“) geht erst der Bogen, dann kommt die Anzeige.
  In Ruhe stehen links „Zurück“, oben „Pause“ oder „Start“, rechts „Weiter“. Drei Rasten sind ein Platz, es geht
  endlos rundum. Wie in jedem Ring holt eine Drehung nach rechts den linken Nachbarn nach oben: rechts herum folgen
  Zurück, Zufall, Aus, die Plätze der Leiste von hinten nach vorn und Weiter. Ein Druck löst aus, die Auswahl bleibt
  stehen. Ein Doppelklick ist hier zwei Klicks.
- **Optionen:** Pause/Start `media-pause`, Weiter `media-next`, Zurück `media-back`, Zufall `media-shuffle` (nur wenn
  Feld 22 nicht leer ist), Aus `media-OnOff` (nicht bei `disable` in Feld 21), die Plätze der Leiste nach ihrem Typ:
  `button`, `switch`, `text`, `light`, `fan` senden `buttonPress2,<id>,button`; `number` öffnet den Regler, `timer` den
  Timer, ein Platz mit Auswahlliste (`input_sel`: Lautsprecher, Playlist, Favoriten …) das
  [Auswahl-Popup](#auswahl-popup).
- **Pause greift vor:** Symbol, Text, abgedunkeltes Cover und die stehende Position erscheinen sofort, die Felder 20
  und 60 des Adapters zählen danach 2,5 s lang nicht. Reagiert der Player nicht, springt die Anzeige zurück.
- **Position:** Der Knob zählt sie selbst weiter, solange es läuft, bis zur Dauer. Der Adapter schickt sie nur neu,
  wenn sie um mindestens 2 s von dem abweicht, was der Knob zählt (Spulen, Titelwechsel), einen Takt gibt es nicht.
  Der Fortschritt läuft in der Randkante von links unten über unten nach rechts unten, mit weißem Kopf. Ohne Dauer
  (Radio): keine Zeiten, kein Fortschritt.
- **Lauftext:** Titel (Feld 182 px) und Interpret (158 px) laufen nur, wenn sie zu breit sind, nacheinander: 2 s
  stehen, mit 24 px/s zum Ende, 2 s stehen, in 0,6 s zurück. An der Feldgrenze hart abgeschnitten, nie „…“. Solange
  gedreht wird oder die Lautstärke-Anzeige offen ist, stehen sie. Ein neuer Titel beginnt vorn. Beim langen Druck in
  die Seitenwahl springt nichts: Der laufende Text blendet aus, dann blendet der Anfang gedämpft ein. Betritt man die
  Seite wieder, beginnt der Lauf vorn.
- **Langer Druck:** eine Ebene zurück – Lautstärke stellen, Auswahl, ohne Fokus, Seitenwahl. Nach dem Fokus-Timeout
  fällt die Auswahl von selbst in den Zustand ohne Fokus.
- **„Sofort auswählen“:** Die Seite beginnt in der Auswahl, einen Zustand ohne Fokus gibt es nicht. Dafür liegt
  „Lautstärke“ als Option rechts neben „Weiter“: Ein Druck darauf, dann stellt Drehen die Lautstärke, bis zum nächsten
  Druck, langen Druck oder 4 s ohne Raste. Das Fokus-Timeout dreht die Auswahl nur auf die Ruhestellung zurück.
- **Cover:** Der Adapter holt das Bild des Players (alexa2 `Player.mainArtUrl`, sonos `current_cover`, spotify-premium
  `player.albumImageUrl`, squeezeboxrpc `ArtworkUrl`; mpd hat keines), schneidet es quadratisch zu, rechnet es auf
  112 × 112 um und liefert es als `c112-<8 Hex>.rgb` über den Bildserver und `/knobimg/`. Nur im Speicher, die letzten
  20. JPEG und PNG, höchstens 5 MB und 8 Millionen Bildpunkte, 5 s zum Laden; dekodiert wird in einem eigenen Thread
  mit Zeitgrenze. Alles andere heißt „kein Cover“: Kreis mit Notensymbol. Der Zwilling behält die letzten vier Cover,
  ein altes bleibt beim Laden höchstens 1 s stehen.
- **Bildschirmschoner von Hand:** Die gedimmte Seite ruht ohne Fokus, die erste Raste weckt und stellt schon die
  Lautstärke, ein Druck weckt nur.
- `data-level` des Canvas: leer = ohne Fokus, `select` = Auswahl, `volume` = Lautstärke stellen; `data-selected` =
  Name der Option (`pause`, `next`, `previous`, `shuffle`, `off`, `volume`, `item<Platz>`), dazu `data-cover`,
  `data-volume`, `data-playing`.
- Beispiele: `knob-cardMedia.txt`, `-pause`, `-radio`, `-empty`, `-cyrillic`, `-old` (58 Felder eines älteren
  Adapters). Der Vite-Server und `vite preview` liefern zu jeder Kennung `c112-<8 Hex>` ein gezeichnetes Ersatzcover.

**English:** The media page of the knob (firmware 0.0.17 or newer). It shows the cover as a circle, the name of the
device, the times, title and artist as scrolling texts and the volume. Turning sets the volume at once; a press brings
an arch with the options: previous, pause/play, next, and further on shuffle, off and the entries of the toolbar.
A toolbar entry with a selection list (speaker, playlist, favorites ...) opens the selection popup. A long
press goes back one level. With "select at once" the page starts in the selection and the volume is an option right of
"next". The adapter fetches the cover of the player (alexa2, sonos, spotify-premium, squeezeboxrpc; JPEG or PNG, up to
5 MB), scales it to 112 x 112 and serves it to the knob; it is kept in memory only.

## Listen

Die Listenkarten `cardEntities` und `cardSchedule` (Service- und Fehlerlisten, Akku-Listen, Termine, Geräte-Details)
sind am Knob kein Ring, sondern eine Liste in einer von zwei Darstellungen. Vorgabe ist die **Walze**. Mit dem Haken
**„Am Knob als Ellipse zeigen“** an der Seite im Admin (nur bei diesen beiden Karten und nur für ein Knob-Panel)
zeigt die Seite die **gespiegelte Ellipse**. Nachrichten, Ereignisse, Rasten und Klicks sind in beiden gleich, sie
unterscheiden sich nur im Bild und am Listenende. Das Grid bleibt ein Ring.

| Walze in Ruhe | zwischen zwei Einträgen | Listenende, 5. Raste | Lauftext | Ellipse in Ruhe | zwischen zwei Einträgen | in der Lücke |
|---|---|---|---|---|---|---|
| ![Walze](../Pictures/nsknob/web/listen-walze-ruhe.png) | ![halb](../Pictures/nsknob/web/listen-walze-halb.png) | ![Ende](../Pictures/nsknob/web/listen-walze-ende.png) | ![Lauftext](../Pictures/nsknob/web/listen-walze-lauftext.png) | ![Ellipse](../Pictures/nsknob/web/listen-ellipse-ruhe.png) | ![halb](../Pictures/nsknob/web/listen-ellipse-halb.png) | ![Lücke](../Pictures/nsknob/web/listen-ellipse-luecke.png) |

- **Ein Eintrag** hat Icon (34 px), den Namen über höchstens zwei Zeilen (16 px) und darunter den Wert (18 px) in
  der Farbe des Icons: bei Schaltern, Lampen und Lüftern „An“ / „Aus“ (Texte Nr. 1 und 2 aus `knobCfg`), bei einer
  Zahl der Wert, bei einem Rollladen nichts, sonst der Text des Eintrags. Ohne Wert steht der Name allein.
- **Walze:** Der gewählte Eintrag steht in einer Kapsel in der Mitte, ihr Rand hat seine Farbe und verblasst beim
  Drehen. Voriger und nächster stehen kleiner und blasser darüber und darunter, weitere laufen zum Rand hin aus. Rechts
  am Rand die Positionsmarke: Länge 52° / Anzahl, mindestens 6°.
- **Ellipse** (Entwurf 3c): großes Icon links bei 9 Uhr, Text rechts davon, Nachbarn darüber und darunter, die
  übernächsten als kleines Icon, alle weiteren als Bogenstücke längs im Rand in der Farbe ihres Eintrags. Das Feld des
  gewählten Eintrags ist eine Lasche, die links offen in den Rand läuft, die Kante nimmt dort seine Farbe an. Bis
  4 Einträge ist der Kranz leer.
- **Überschrift:** oben in einem Rechteck mit runden Enden (18 px hoch, Text höchstens 84 px, danach hart
  abgeschnitten), es liegt über der Liste. In der Seitenwahl steht sie wie bei jeder Seite groß zwischen den Pfeilen
  und wandert beim Betreten in ihr Feld.
- **Drehen:** 3 Rasten je Eintrag, nie beschleunigt. Nach 1 s ohne Raste läuft die Liste auf den nächsten ganzen
  Eintrag, wie der Ring. Rechts drehen führt zum nächsten Eintrag. Ein Druck, der etwas auslöst, lässt den Rand von
  Kapsel oder Lasche kurz weiß aufblitzen.
- **Klick, Doppelklick, langer Druck** wie im Grid: `buttonPress2,<id>,button`, mit Bit der Maske (Feld 134) beim
  Doppelklick `buttonPress3,<id>,button` oder das Popup von Licht, Lüfter und Regler. Rollladen und Timer öffnen ihr
  Popup mit dem Klick, `input_sel` das [Auswahl-Popup](#auswahl-popup). Termine haben nie eine Zweitfunktion. Ein
  langer Druck führt in die Seitenwahl, dort steht die Liste gedämpft auf dem ersten Eintrag.
- **Zu lange Namen:** Es gibt nur eine Schriftgröße. Passt der Name nicht in eine Zeile, stehen so viele Wörter wie
  möglich in der ersten und der ganze Rest in der zweiten. Passt schon das erste Wort nicht, bleibt er einzeilig. Zu
  lang kann also nur die letzte Zeile sein, sie ist am Feldrand hart abgeschnitten. Beim gewählten Eintrag läuft sie
  als **Lauftext**: 2 s nach der letzten Raste, wenn die Liste auf einem ganzen Eintrag steht (nach einem angefangenen
  Schritt kommt die Sekunde bis zum Einrasten dazu), mit 24 px/s zum Ende, dort 2 s, in 0,6 s zurück. Die erste Raste setzt sie
  auf den Anfang, ein neuer Name ebenso, ein neuer Wert lässt sie weiterlaufen. In der Seitenwahl, unter einem Popup
  und auf der gedimmten Seite steht sie.
- **Leere Liste** (`0?0`): Überschrift und Text Nr. 24 „Keine Einträge“.

### Mehrere Nachrichten

Eine Liste hat bis zu **48 Einträge**, eine Nachricht nur 20 Plätze. Der Adapter verteilt die Liste deshalb auf
mehrere `entityUpd`, die **Teile**. Jeder Teil ist eine ganze Nachricht mit Kopf, 20 Plätzen und der Maske in Feld 134
wie beim Grid, dahinter:

| Feld | Inhalt |
|---|---|
| 135 | Lage `<erster>?<gesamt>`: Nummer des Eintrags auf dem ersten Platz in der ganzen Liste (ab 0) und Länge der Liste |
| 136 | Art: `0` oder leer = Walze, `1` = Ellipse |

| halb angekommen, Walze | halb angekommen, Ellipse | vollständig, 30 Einträge | Termine | Termine als Ellipse | leere Liste | Seitenwahl |
|---|---|---|---|---|---|---|
| ![Walze](../Pictures/nsknob/web/listen-walze-teile.png) | ![Ellipse](../Pictures/nsknob/web/listen-ellipse-teile.png) | ![30](../Pictures/nsknob/web/listen-ellipse-30.png) | ![Termine](../Pictures/nsknob/web/listen-termine.png) | ![Termine](../Pictures/nsknob/web/listen-termine-ellipse.png) | ![leer](../Pictures/nsknob/web/listen-leer.png) | ![Seitenwahl](../Pictures/nsknob/web/listen-seitenwahl.png) |

- Der Knob führt einen Speicher mit `<gesamt>` Plätzen (`listStore.ts`). Ein Teil überschreibt seine Einträge, alles
  andere bleibt. Die Länge gilt ab dem ersten Teil, Positionsmarke und Kranz stimmen also sofort.
- Ein Eintrag, den noch kein Teil gebracht hat, ist **unbekannt**: in der Walze ein leerer Platz, im Kranz der Ellipse
  ein Bogenstück in einer festen Farbe aus seiner Nummer (`knobListPlaceholderColor`, Farbton Nummer × 137°). Man kann
  hinrollen, ein Klick bewirkt nichts. Kommt der Teil, erscheint der Eintrag an seinem Platz, nichts verschiebt sich.
- Ändert sich ein Wert, kommt nur der betroffene Teil. Gewählter Eintrag, Lage und Lauftext bleiben.
- Ändert sich die Länge, bleibt die gewählte **Nummer**. Liegt sie hinter dem neuen Ende, gleitet die Liste auf den
  letzten Eintrag.
- `pageType` leert den Speicher der kommenden Seite. Kehrt dieselbe Karte mit derselben Überschrift nach einem Popup
  zurück, bleiben Speicher, Ebene und gewählter Eintrag.
- **Grenze 48:** Ein `<gesamt>` über 48 gilt als 48, Einträge mit einer Nummer ab 48 werden verworfen. Ist die Lage
  da, aber falsch (keine Zahlen, `<erster>` nicht kleiner als `<gesamt>`), zählt nur der Kopf. Ohne Feld 135 ist die
  Nachricht die ganze Liste, ohne Feld 136 eine Walze.

### Listenende

- **Walze, „schweres Umspringen“:** Wer am Ende weiterdreht, dehnt die Liste. Sie rückt bis 16 px nach, die Abstände
  wachsen um bis zu 25 %, der Rand der Kapsel blendet aus, und der Eintrag vom anderen Ende lugt blass herein, bei der
  5. Raste 81 px entfernt. Mit der 6. Raste springt sie in 180 ms um. 0,6 s ohne Raste: alles federt zurück, der
  Zähler beginnt bei 0. Zurückdrehen nimmt erst die Dehnung heraus. Gewählt bleibt dabei der letzte Eintrag, ein
  Klick wirkt auf ihn. Mit 1 bis 3 Einträgen springt nichts um, die Liste gibt nur zwei Rasten weit nach.
- **Ellipse, die Lücke:** Der Kranz ist rund. Zwischen dem letzten und dem ersten Eintrag liegt ein leerer Platz mit
  einem Umlaufzeichen und einer Linie, im Kranz eine dünne Querlinie. Von Ende zu Anfang sind es 6 Rasten. In der
  Lücke rastet nichts: Nach 1 bis 4 Rasten läuft die Liste auf den Eintrag zurück, auf dem sie zuletzt eingerastet
  war (vier Rasten vor und eine zurück führen also zurück), ab der 5. zieht sie hinüber. Wer ohne Halt aus der Mitte
  der Liste in die Lücke dreht, landet an dem Ende, von dem er kam. Ein Klick bewirkt nichts, solange die Anzeige in
  der Lücke steht, auch wenn sie schon zurückläuft.

### Auswahl-Popup

`popupInSel` für Einträge vom Typ `input_sel` (Lautsprecher, Playlist, Szenen …): im Ring, in einer Liste, auf einem
Platz der Mediaseite und nach dem langen Druck auf einen Indikator, den der Adapter mit `pageType~popupInSel~…`
beantwortet. Der Zwilling fragt mit `event,pageOpenDetail,popupInSel,<id>`, der Adapter antwortet mit
`entityUpdateDetail2`:

| Feld | Inhalt |
|---|---|
| 1, 3, 4 | ID, Akzentfarbe, Überschrift |
| 5 | aktueller Eintrag als Text, nur ohne Feld 7 benutzt |
| 6 | die Einträge dieses Teils, mit `?` getrennt, ohne Zeilenumbruch |
| 7 | Nummer des aktiven Eintrags in der ganzen Liste |
| 8 | Lage `<erster>?<gesamt>` wie in Feld 135 der Listen, höchstens 48 |

| Auswahl | 48 Einträge, erst ein Teil da |
|---|---|
| ![Auswahl](../Pictures/nsknob/web/listen-auswahl.png) | ![48](../Pictures/nsknob/web/listen-auswahl-48.png) |

- Immer eine Walze, ohne Icons und Werte: Haken im Kreis beim aktiven Eintrag, sonst ein leerer Kreis. Dieselben
  Regeln für Umbruch, Lauftext, Teile, unbekannte Einträge und das Listenende wie auf der Seite.
- Es **öffnet beim aktiven Eintrag**. Der Adapter schickt den Teil mit ihm zuerst, die übrigen füllen nach.
- **Klick:** `event,buttonPress2,<id>,mode-insel,<nummer in der ganzen Liste>`, danach
  `event,buttonPress2,popupInSel,bExit`. Er wählt und schließt, auch beim schon aktiven Eintrag.
- **Langer Druck** und `timeout` brechen ab: nur `bExit`. Kommt 2 s lang keine Antwort, schließt es mit `bExit`, und
  auf einer Listenseite steht 2 s lang unten Text Nr. 9 („Keine Antwort“, rot, 14 px bei y 206).
- Ein `entityUpdateDetail2` für ein geschlossenes Popup wird ignoriert.

`data-page` des Canvas ist im Popup `select`. Für Liste und Popup stehen dort außerdem `data-list-kind` (`roller`,
`ellipse`), `data-list-total`, `data-list-known` (angekommene Einträge), `data-list-pos` (Lage in Einträgen) und
`data-selected` (Nummer des gewählten Eintrags, leer in der Lücke und in einer leeren Liste), im Popup
`data-list-active`.

Beispiele: `knob-cardEntities.txt` (Walze, 12 Einträge), `-ellipse`, `-empty`, `-30` (zwei Teile), `-update` (danach
nur ein Teil mit einem neuen Wert), `-shrink` (30 → 25), `-48-long` (fünf Teile), `knob-cardSchedule.txt`,
`knob-popupInSel.txt`, `knob-popupInSel-48.txt` (drei Teile, der mit dem aktiven Eintrag zuerst).

**English:** The list cards `cardEntities` and `cardSchedule` are no ring on the knob: they are a list, drawn as a
roller (default) or, with the checkbox "Show as an ellipse on the knob" at the page in the admin, as a mirrored
ellipse with the other entries on the rim. An entry shows its icon, its name on up to two lines and its value; the last
line of a name that is too long scrolls while its entry is selected. A list has up to 48 entries. The adapter sends
them in several `entityUpd` messages (field 135 `<first>?<total>`, field 136 the kind), the knob shows the first one at
once and fills in the rest. At the end of the list the roller stretches and jumps to the other end with the sixth
step; the ellipse has a gap of six steps. An entry of the type `input_sel` opens the selection popup (`popupInSel`,
content in `entityUpdateDetail2` with the active entry in field 7 and the position in field 8): it opens at the active
entry, a click selects and closes, a long press cancels.

## Diagramme

Die drei Diagramm-Karten haben denselben Aufbau: Das Diagramm liegt als Ring um ein **Mittelfeld** und **dreht sich
mit dem Drehrad**. **Gewählt ist, was oben steht.** Dorthin zeigt eine kleine pfeilartige Erhebung am Rand des
Mittelfelds, die Mitte zeigt Wert und Bezeichnung der gewählten Stelle. Die Zeit läuft im Uhrzeigersinn, Rechtsdrehen
führt zu älteren Werten. Gesendet wird im Diagramm nichts: Drehen und Klick bleiben auf dem Gerät. Ein langer Druck
führt wie überall zur Seitenwahl.

| Balken nach innen | Balken nach außen | 7 Tage, offene Reihe | negative Werte | Linie 24 h | Linie 7 Punkte | Linie 7 Tage |
|---|---|---|---|---|---|---|
| ![innen](../Pictures/nsknob/web/diagramm-balken-innen.png) | ![außen](../Pictures/nsknob/web/diagramm-balken-aussen.png) | ![7 Tage](../Pictures/nsknob/web/diagramm-balken-7.png) | ![negativ](../Pictures/nsknob/web/diagramm-negativ.png) | ![Linie](../Pictures/nsknob/web/diagramm-linie-24.png) | ![7 Punkte](../Pictures/nsknob/web/diagramm-linie-7.png) | ![Woche](../Pictures/nsknob/web/diagramm-woche.png) |

| Torte, Übersicht | Stück gewählt | Stück mit 0 | leeres Diagramm | Seitenwahl |
|---|---|---|---|---|
| ![Übersicht](../Pictures/nsknob/web/diagramm-torte-uebersicht.png) | ![Stück](../Pictures/nsknob/web/diagramm-torte-stueck.png) | ![0](../Pictures/nsknob/web/diagramm-torte-null.png) | ![leer](../Pictures/nsknob/web/diagramm-leer.png) | ![Seitenwahl](../Pictures/nsknob/web/diagramm-seitenwahl.png) |

### Bedienung

| Diagramm | Drehen | Klick | Ruhestellung |
|---|---|---|---|
| **Balken** (`cardChart`) | wie ein Auswahlmenü: **3 Rasten je Balken**, das Diagramm läuft mit und fängt nach einer Sekunde Ruhe den nächsten Balken | zurück zur Ruhestellung | der neueste Balken steht oben |
| **Linie** (`cardLChart`) | **winkelgleich**: 6° je Raste, eine Umdrehung des Rads dreht das Diagramm einmal herum. Nach kurzem Stillstand (0,12 bis 0,25 s) fängt es weich die nächste Stelle des Rasters. Gezählt wird vom Stand des Rads, nicht von der gefangenen Stelle: Hin und zurück landet es immer an derselben Stelle. Bei wenigen Punkten fällt eine einzelne Raste zurück | zurück zur Ruhestellung | das neue Ende der Kurve steht oben |
| **Torte** (`cardPChart`) | wie ein Auswahlmenü: **3 Rasten je Stück**. Aus der Übersicht holt schon die erste Raste das Nachbarstück der Naht nach oben (rechts das letzte, links das erste). Dreht man, während sie zur Übersicht zurückläuft, gilt wieder das Stück, das oben am nächsten ist | Übersicht → erstes Stück, Stück → Übersicht | Übersicht: Naht oben, keine Erhebung, Mitte mit Titel und Summe |

- **Nach 30 s** ohne Eingabe gleitet jedes Diagramm auf dem kürzeren Weg in die Ruhestellung zurück.
- **Naht:** Zwischen dem neuesten und dem ältesten Wert von Balken und Linie steht eine gestrichelte Linie mit einer
  Kerbe am Rand. Der Ring bleibt geschlossen, es gibt keine Lücke und kein Wort. Bilden die Werte keinen Kreis (Feld
  „Ring“ = `0`, etwa sieben Wochentage aus einem Skript), bleibt ein Platz frei und die Naht-Linie steht in seiner
  Mitte. Dort fängt nichts: Die Balken drehen zum anderen Ende weiter, bei der Linie gilt das nähere Ende.
- **Raster der Linie:** Mit dem Feld „Zeit“ der kleinste Schritt aus 5, 10, 15, 30 min, 1, 2, 3, 6, 12, 24 h, der
  mindestens 6° ausmacht, auf runden Uhrzeiten, dazu das neue Ende (24 h: 30 min). Ohne Zeit jeder Punkt, über 60
  Punkte 60 gleich verteilte Stellen samt beiden Enden. Eine Stelle näher als 3° am neuen Ende entfällt. Die Mitte
  zeigt den Wert der gezeichneten Kurve an dieser Stelle (am neuen Ende genau den letzten Wert) und ihre
  Uhrzeit, bei einem Fenster über 24 h mit dem Wochentag davor („Fr 15:00“, Texte Nr. 26 bis 32 aus `knobCfg`).
- **Linie gerade oder weich:** bis 24 Punkte gerade Verbindungen mit eingezeichneten Punkten, darüber eine weiche
  Kurve (monotone kubische Interpolation über den Winkel, läuft durch jeden Punkt).
- **Balken** wachsen von außen nach innen. Mit dem Haken **„Am Knob: Balken von innen nach außen“** an der Seite im
  Admin (nur bei Balken und nur für ein Knob-Panel, `knobBarsOutward`) wachsen sie von der Mitte zum Rand. Bei
  negativen Werten ist der Kreis der Null der Grundkreis. Die Skala rechnet der Knob selbst (höchstens vier Stufen).
- **Neue Werte** von Balken und Linie blenden in der Ruhestellung in 0,35 s über. Ist das Diagramm gedreht, wartet die
  ganze Nachricht samt Überschrift und Navigation (nur die letzte), bis es zurück in der Ruhestellung ist: Sonst
  spränge jeder Wert unter der Erhebung weiter. In der Seitenwahl und unter einer Meldung wird nichts
  zurückgehalten. Die Stücke einer Torte gleiten in 0,5 s auf ihre neuen Winkel, das gewählte Stück bleibt oben. Eine
  andere Anzahl von Stücken ist ein neues Diagramm.
- **Seitenwahl:** Das Diagramm ruht dort. Beim langen Druck blendet es von dem Stand, in dem man es verlassen hat, in
  die gedämpfte Ruhestellung über.
- **Torte:** Rand, Spitze und Text der Mitte wechseln an der Grenze zweier Stücke hart zum nächsten Stück, die Stücke
  selbst werden stufenlos gedämpft. Ein Stück unter 5° wird auf 5° verbreitert, seine Prozentzahl bleibt die echte. Ein Stück mit 0 hat keine
  Fläche, bleibt aber wählbar. Der Legendenmodus bestimmt, was in Stück und Mitte steht (0 Name, 1 Name und Wert, 2
  Name und Prozent, 3 alles). Die Summe in der Übersicht gibt es nur in den Modi 1 und 3 und nur, wenn alle Stücke
  dieselbe Einheit haben.
- **Leeres Diagramm** (keine Balken, weniger als zwei Punkte, alle Stücke 0): Mittelfeld ohne Erhebung mit der
  Überschrift und Text Nr. 25 („Keine Daten“, ohne ihn „No data“). Drehen und Klick bewirken nichts.

### Nachrichten

Ein Diagramm ist immer **eine** Nachricht. Alle Zahlen von Balken und Linie sind ganze Zahlen im Zehnfachen.

```
Balken  entityUpd~<Kopf, Felder 1-13>~<Farbe>~<Einheit>~<Y-Stufen>~<Wert>^<Rand>^<Mitte>~ … ~~<Ring>~<Richtung>
Linie   entityUpd~<Kopf>~<Farbe>~<Einheit>~<Y-Stufen>~<x>^<Rand>^<Mitte>+ … ~<x>:<y>~ … ~~<Ring>~<Zeit>
Torte   entityUpd~<Kopf>~~<Legendenmodus>~<Summe>~<Name>~<Zahl>~<Werttext>~<Farbe>~ …
```

| Teil | Bedeutung |
|---|---|
| `<Wert>^<Rand>^<Mitte>` | Balken oder X-Strich mit Beschriftung am Rand (dreht mit, höchstens 8 Zeichen) und Bezeichnung für die Mitte (höchstens 12 Zeichen). `3^0:00` = beides gleich, `2^^1:00` = nur in der Mitte, `84^Mo^Montag` = beide |
| leeres Feld | beendet die Werte, dahinter stehen die beiden Zusatzfelder |
| „Ring“ | `1` = der letzte Wert schließt an den ersten an (rollendes Zeitfenster aus der Datenbank), `0` = offene Reihe mit freiem Platz (Skript-Datenpunkt) |
| „Richtung“ (Balken) | `0` = von außen nach innen, `1` = von innen nach außen |
| „Zeit“ (Linie) | Minute der Woche bei x = 0 in Ortszeit (Montag 00:00 = 0), x zählt dann Minuten. Leer = x hat keine Zeitbedeutung, die Mitte zeigt die Bezeichnung des X-Strichs am gewählten Punkt |
| Summe (Torte, Feld 16) | fertiger Text wie `11,50 kWh`, leer = keine |

Was der Adapter für den Knob anders macht als für ein NSPanel (dessen Nachrichten bleiben, wie sie sind):

- **Balken aus der Datenbank:** jede Stunde mit ihrer Uhrzeit für die Mitte, am Rand dieselben Beschriftungen wie am
  NSPanel. Mehr als 60 Stunden fasst der Adapter zusammen (Mittelwert), mit dem kleinsten Block aus 2, 3, 4, 6, 12,
  24 Stunden, der höchstens 60 Balken ergibt: sieben Tage sind 56 Balken zu 3 Stunden, bezeichnet mit Wochentag und
  Anfangszeit, am Rand steht der Wochentag, wo er beginnt. Der Admin zeigt dazu einen Hinweis.
- **Balken aus einem Skript-Datenpunkt:** der Text unverändert, ein leerer Wert wird `0`, von mehr als 60 Balken
  bleiben die letzten (Warnung im Log). Ist die Nachricht zu lang, kürzt der Adapter nur so weit wie nötig: Mitte auf
  8 Zeichen, Rand auf 4, keine eigene Mitte, wo ein Rand steht, Rand nur an jedem vierten Balken und ohne Mitte,
  zuletzt ohne Beschriftung. Die Werte bleiben immer.
- **Linie aus der Datenbank:** echte Werte ohne den automatischen Faktor des NSPanel (keine Einheit „W x10“), Y-Stufen
  in 1-2-5-Schritten ohne die Zwei-Zeichen-Grenze, X-Striche auf vollen Stunden, „Ring“ `1` und „Zeit“. Die Punkte
  werden wie bisher ausgedünnt, bis die Nachricht in 1017 Byte passt (rund 120 Punkte bei Werten bis 99,9, rund 70 bei
  fünfstelligen). Fenster über 24 h: ein Strich mit dem Wochentag an jeder Mitternacht.
- **Torte:** Namen bis 32 Zeichen, Werttexte mit Komma, die Summe in Feld 16, „Sonstiges“ mit Werttext, wenn alle
  Stücke dieselbe Einheit haben.

Der Knob behält die letzten 60 Balken, die ersten 240 Punkte, 32 X-Striche und 8 Stücke. Beispiele:
`scripts/examples/knob-cardChart*.txt`, `knob-cardLChart*.txt`, `knob-cardPChart*.txt`.

## QR-Seite

`cardQR` ist auf der Leitung die Nachricht des NSPanels, ohne weitere Felder: Feld 14 der Text des Codes, 15–20 der erste
Eintrag (Netzname, Adresse, Nummer), 21–26 das Passwort (`text`) oder der Schalter (`switch`).

- **Code:** heller Grund über das ganze Display, schwarze Module in der größten ganzen Pixelgröße, bei der die Ecken ein
  Modul vom Rand entfernt bleiben: Version 1 7 px, 2 6 px, 3 5 px, 4 und 5 4 px, 6 bis 9 3 px. Kodiert werden Bytes mit
  Fehlerkorrektur L, passt M in dieselbe Version, dann M. Überschrift gebogen darüber (18, 16, 14 oder 12 px), erst was mit
  12 px nicht passt, wird abgeschnitten.
- **Einträge:** Ein Druck zeigt sie einzeln: Icon, Name, Wert. Drei Schritte wechseln den Eintrag, im Kreis. Werte stehen in
  DejaVu Sans Mono, das Passwort in Vierergruppen, Ziffern gelb, Sonderzeichen orange, Leerzeichen als blaues `␣`.
- **Druck** auf einem Schalter sendet `buttonPress2,<id>,OnOff,<0|1>`, auf jedem anderen Eintrag führt er zum Code zurück.
  **Lang:** Einträge → Code → Seitenwahl.
- Ein Eintrag ohne Name und Wert zählt nicht. Ohne Einträge (freier Text) tut ein Druck nichts. Ein verborgenes Passwort hat
  nur einen Namen, mit Schalter kommt gar keins.
- Nach dem Timeout steht wieder der Code da, auch auf einer abgedunkelten Seite.

Rechnung in `qr.ts`, Zeichnung in `qrDrawing.ts`. Beispiele: `knob-cardQR.txt`, `-short`, `-long`, `-hidden`, `-switch`,
`-url`, `-free`.

## Alarm und Unlock: Tresor

Die Seite `cardAlarm` (Firmware ab 0.0.25) als Tresortür. Außen dreht der Kranz mit den Ziffern 0 bis 9 und einem
Messingfeld, oben steht ein Fenster fest, in der Mitte liegt die Tür mit Riegeln, Griffkreuz und Codefenster.

![Zustände](../Pictures/nsknob/web/tresor-zustaende.png)

| Zustand | Riegel | Kante | Eingabe |
|---|---|---|---|
| Tür, scharf, ausgelöst und entschärfbar | zu | grau | ja |
| unscharf | offen, der Spalt leuchtet grün | grau | ja |
| wird scharf, wird unscharf | halb | orange | nein, im Codefenster steht der Hinweis |
| ausgelöst | zu | orange | nein |
| Sperre nach falschem Code | wie davor | rot | nein, die Sekunden zählen herunter |

| Eingabe | Wirkung |
|---|---|
| Drehen | wählt, 3 Schritte je Platz, rechts herum die nächste größere Ziffer |
| Klick auf eine Ziffer | übernimmt sie sofort, höchstens 10 |
| Klick auf das Messingfeld | eine Aktion: sendet Code und Aktion. Mehrere: öffnet die Walze mit den Aktionen, dort sendet der Klick |
| Doppelklick | löscht die letzte Ziffer (zweiter Klick binnen 0,25 s) |
| langer Druck | leert den Code und geht in die Seitenwahl. Aus der Walze nur zurück zur Eingabe, der Code bleibt |

- Nach 30 s ohne Eingabe ist der Code weg, ebenso beim Verlassen und Abdunkeln.
- Ohne Code kommt erst „Code fehlt“ (3 s), der zweite Druck sendet trotzdem. Ist kein Code nötig (Feld 31 = `0`), steht
  das Messingfeld gleich oben und der erste Druck sendet.
- **Nachricht:** die 26 Felder des NSPanels, dahinter 27–29 leer, 30 Restsperre in Sekunden, 31 Code nötig (`1`/`0`),
  32 Ergebnis der letzten Eingabe (`ok`/`fail`, nur einmal). Gesendet wird `buttonPress2,<id>,<Aktion>,<Code>`.
- **Antwort:** Feld 32 entscheidet. Füllt der Adapter die Felder und nennt kein Ergebnis, ist die Nachricht noch keine
  Antwort. Fehlen die Felder (älterer Adapter), heißt eine Sperre „falsch“ und alles andere „richtig“, die Sekunden
  kommen dann aus dem Text. Nach 3 s: „Keine Antwort“.
- **Tür mit Ziel:** Das nächste `pageType` heißt „Offen“. Die neue Seite ist sofort quittiert und erscheint nach 1,4 s,
  wenn die Riegel eingefahren sind. Bildschirmschoner und Meldungen warten nicht.
- **Der Code** steht nur in `AlarmDeck` und im gesendeten Ereignis, nie im Log, in den Attributen des Canvas oder im
  Schlüssel des Bildes. `data-selected` bleibt auf dieser Seite leer, `data-level` nennt den Zustand.

**Eingabeart:** im Admin am Knob wählbar, Tab „NSPanel-Einstellungen“, in der Kachel des Knob unter „Code-Eingabe
(Alarm, Unlock)“ (beim Browser-Zwilling im Dialog des Web-Panels). Die Auswahl schreibt in den Datenpunkt
`panels.<id>.cmd.knobAlarmInput` (Zahl, Vorgabe 2). Wie bei der [Dreh-Beschleunigung](#dreh-beschleunigung) gibt es
nichts zu speichern und keinen Neustart: Der Adapter schickt dem Knob sofort ein neues `knobCfg` mit dem Wert in
**Feld 8**. Fehlt das Feld oder ist es leer oder unbekannt, gilt 2. Ein angefangener Code ist nur dann weg, wenn sich
die Art ändert.

| Wert | im Admin | Start | Ziffer übernehmen |
|---|---|---|---|
| `2` (Vorgabe) | Wie ein Tresor | immer 0 | Richtungswechsel, die letzte mit dem Druck, der auch sendet |
| `0` | Ziffer per Druck, zufällige Startziffer | zufällige Ziffer | Druck |
| `1` | Ziffer per Druck, Start bei 0 | immer 0 | Druck |

Das Gerät braucht dafür eine Firmware, die Feld 8 liest. Bis 0.0.28 tut sie das nicht, dort gilt `NluiKnobAlarmInput`
(Vorgabe `0`). Im Mock des Zwillings geht `?alarmInput=0|1|2` vor `knobCfg`.

**English:** The way the code is entered is chosen in the admin at the knob ("Code entry (alarm, unlock)"): like a safe
(default, changing the direction takes a digit over), or a press per digit with the wheel starting at a random digit or
at 0. It is the state `panels.<id>.cmd.knobAlarmInput` (2, 0, 1) and field 8 of `knobCfg`, so it takes effect at once.
The knob itself needs a firmware that reads field 8 (newer than 0.0.28), the web panel twin follows it already.

Bei `2` übernimmt die Umkehr die Ziffer, sobald der Kranz einen ganzen Platz (3 Schritte) zurück ist. Ein oder zwei
Schritte Zittern tun nichts, die erste Richtung ist frei, das Messingfeld ist keine Ziffer. Dieselbe Ziffer zweimal: eine
volle Umdrehung weiter, dann umkehren.

![Eingabeart 2 mit dem Code 3-7-2](../Pictures/nsknob/web/tresor-eingabeart-2.png)

Beispiele: `knob-cardAlarm.txt` (Tür), `-old.txt` (Adapter ohne die neuen Felder), `-nocode.txt`, `-disarmed.txt`,
`-armed.txt`, `-arming.txt`, `-pending.txt`, `-triggered.txt`, `-triggered-disarm.txt`, `-locked.txt`.

## Seitenliste und lokales Blättern

In der Seitenwahl schickte der Knob früher je Seite ein Ereignis, und der Adapter lieferte jede Zwischenseite ganz aus.
Wer sechs Seiten weiterdrehte, sah sekundenlang nichts. Seit Firmware 0.0.22 bekommt der Knob die Seiten der Ebene als
Liste und blättert darin selbst. Erst die Seite, auf der die Auswahl stehen bleibt, wird angefordert. Die Liste pflegt
allein der Adapter, der Knob hält sie nur. Kein anderes Panel-Modell bekommt sie.

**Ebene** heißt: alle Seiten, die man von der aktuellen aus mit „weiter“ und „zurück“ (erste Belegung der Pfeile)
erreicht. Die Seite darüber, die Startseite und der Bildschirmschoner gehören nicht dazu, sie hängen als Zusatzeinträge
hinten an.

### Nachrichten

```
pageList~<generation>~<erster>?<gesamt>~<stelle>~<ebene>~<ring>~<eintrag>~<eintrag>…
eintrag   <überschrift>~<seitenart>~<links>~<rechts>~<merkmale>
richtung  <ziel>?<symbol>?<farbe>          doppelt belegt: <ziel1>:<ziel2>?<symbol1>:<symbol2>?<farbe1>:<farbe2>

pageType~<karte>~<generation>?<stelle>     die Seite ist dieser Eintrag der Liste
event,pageGo,<generation>,<stelle>         diese Seite zeigen
event,pageList,<generation>                Liste bitte, 0 = der Knob hat keine
```

| Feld | Inhalt |
|---|---|
| Generation | `1` bis `65535`, jede Liste mit anderem Inhalt bekommt eine neue |
| `<erster>?<gesamt>` | wie bei den [Listen](#mehrere-nachrichten): Die Liste kommt in so vielen Nachrichten, wie sie mit 1017 Byte braucht. Gültig ist sie erst mit dem letzten Teil, bis dahin gilt die alte |
| Stelle | Eintrag, auf dem die Navigation des Adapters steht. `<gesamt>`, wenn sie auf einer abgeschnittenen Seite steht (siehe unten) |
| Ebene | Zahl der Einträge der Ebene, sie stehen vorn in Blätter-Reihenfolge, dahinter die Zusatzeinträge |
| Ring | `1` = die Ebene schließt sich. Nur für die Anzeige, geblättert wird nach den Zielen |
| Überschrift | wie in der Titelzeile der Seite, höchstens 39 Byte |
| Seitenart | der Name aus `pageType`, eine Liste als Ellipse mit `?1` dahinter, der Bildschirmschoner als `screensaver` |
| Ziel | Nummer eines Eintrags. Eine Richtung ohne Ziel ist ein leeres Feld, fehlt bei doppelter Belegung nur eines, steht dort `-` |
| Symbol, Farbe | die Felder der Navigation dieser Seite, mit zwei Zielen `erste:zweite` |
| Merkmale | `1` = gesperrt, `2` = die Seite blättert erst durch ihre eigenen Einträge |

96 Einträge (Ebene und Zusatzeinträge zusammen) sind die Obergrenze je Ebene. Mehr ist ein **Konfigurationsfehler**: Der
Adapter meldet ihn einmal je Start als Fehler im Log (Panel, Zahl der Seiten) und schneidet die Liste in
Blätter-Reihenfolge nach 96 Einträgen ab, erst die Seiten der Ebene, dann die Zusatzeinträge, soweit Platz ist. Verweise
auf Abgeschnittenes sind „kein Ziel“, und das `pageType` einer abgeschnittenen Seite hat kein Feld 2. Im Admin steht
bei den Knobs einer Seite ein Fehlerhinweis (Reiter „Navigation“ der Seite), solange eine Ebene darüber liegt. Läuft der
Adapter mit dem Panel nicht, zählt der Admin nur die zugewiesenen Seiten.

### Wann der Adapter die Liste schickt

| Anlass | Adapter schickt |
|---|---|
| Start des Knobs | die Liste der Startebene nach `knobCfg`, dann `pageType` mit der Stelle |
| Seite derselben Ebene (Blättern, `pageGo`, Sprung, zurück aus Schoner oder Popup) | nur `pageType~<karte>~<generation>?<stelle>` |
| Seite einer anderen Ebene (Seite darüber, Startseite, Ziel eines Navigations-Eintrags, Sprung aus ioBroker) | neue Liste mit neuer Generation, dann `pageType` |
| Überschrift, Sperre oder Merkmal eines Eintrags ändert sich | neue Liste mit neuer Generation, ohne `pageType` |
| `event,pageList` oder `pageGo` mit fremder Generation | dieselbe Liste noch einmal |
| erzeugte Unterseite (Gerätedetails), Popup als Seite | nichts, ihr `pageType` hat kein Feld 2 |

Die Überschriften liest der Adapter beim Start des Knobs aus den Seiten, ohne sie zu zeigen. Zeigt eine Seite später
eine andere Überschrift als ihr Eintrag, geht die Liste neu hinaus. Überschriften aus einem State liest er alle 10 Minuten
neu. `pageGo` springt direkt zur Seite des Eintrags: Seite, „Seite gesperrt“, Systemseite oder Bildschirmschoner wie
bei jedem gezielten Sprung, nie eine Zwischenseite.

### Verhalten in der Seitenwahl

Vorlage ist die Firmware ab 0.0.22 (`pageStep()`, `previewShow()`, `previewEnd()`, `tickPages()`, `onPageList()`), der
Zwilling folgt ihr Regel für Regel.

- Drehen verschiebt nur die Auswahl, 2 Schritte je Seite wie bisher. Es geht kein Ereignis hinaus. Im selben Bild
  stehen Überschrift und Pfeile mit Symbol und Farbe aus dem Eintrag, der Bogen der doppelten Belegung und der
  verschwommene Platzhalter der Seitenart blenden in 0,2 s ein. Den alten Inhalt einer Seite zeigt der Knob dabei nie.
- Platzhalter sind die Bilder der Firmware (`nlui_ui_platzhalter.h`): Ring, Heizung, Musik, Liste als Walze, Liste als
  Ellipse (`cardEntities?1`), Balken (`cardChart`), Linie (`cardLChart`), Torte (`cardPChart`), Tresor (`cardAlarm`, aus
  einem Bild des Zwillings), Rollladen und „unbekannt“. „Unbekannt“ bekommen leere und unbekannte Seitenarten, `cardPower`, `cardQR` und der
  Bildschirmschoner als Ziel. Ob eine Liste Walze oder Ellipse ist, weiß nur die Seitenliste, ohne sie gilt die Walze.
- Steht die Auswahl 200 ms (`KNOB_PAGE_GO_DELAY_MS`, wie die Firmware ab 0.0.29), fordert der Knob die Seite an. Ein Klick betritt die Seite, sobald ihr
  Inhalt da ist. Kommt er nach dem letzten Schritt, bevor die Anforderung hinaus ist, gilt er der Seite davor. Solange der Knopf gedrückt ist, geht keine Anforderung hinaus.
- Nur eine Anforderung ist unterwegs. Die nächste folgt, wenn der Inhalt der Antwort übernommen ist, oder nach 3 s
  („Keine Antwort“, die Auswahl fällt auf die gezeigte Seite zurück). Die 3 s gelten auch, wenn `pageType` schon da ist
  und nur der Inhalt fehlt. Kommt er danach noch, wird die Seite wie bei einem Sprung betreten.
- Eine Antwort, die überholt ist (die Auswahl steht inzwischen woanders), übernimmt der Knob, zeigt sie aber nicht: Die
  Vorschau bleibt, die nächste Anforderung folgt. Eine Seite, die nicht angefordert war, nimmt die Auswahl mit, ihre
  Überschrift und ihr Platzhalter stehen sofort da.
- Steht die Auswahl wieder auf der gezeigten Seite, ist sie sofort da und nichts wird gesendet. Ausnahmen: Ist eine
  Anforderung unterwegs, oder kam hinter der Vorschau ein neuer Stand der gezeigten Seite, bleibt sie Vorschau und wird
  mit `pageGo` auf die eigene Stelle neu angefordert. Nur Listen übernehmen einen neuen Stand hinter der Vorschau.
- Der Doppelklick wählt die zweite Belegung, Drehen folgt dann dem zweiten Ziel. Nach jedem Schritt gilt wieder die
  erste. Die Anforderung für den gewählten Eintrag ist dann schon unterwegs (ein Druck davor gilt
  der Seite davor), die für das Ziel folgt auf ihre Antwort. Hat der gewählte
  Eintrag keine doppelte Belegung, bewirkt er nichts.
- Ein langer Druck gilt der gezeigten Seite und beendet die Vorschau ohne `pageGo`. Kommt gerade eine Seite
  (`pageType` ist da), bewirkt er nichts.
- Auf einem Zusatzeintrag (er hat keine Ziele) führt nur die Gegenrichtung zurück, weiter geht es erst mit der Liste
  der neuen Ebene. Dieser Pfeil ist hell und weiß, der
  andere blass. Der Rückweg gilt nur für die laufende Auswahl. Nach einem Sprung auf einen Zusatzeintrag gibt es keinen,
  und ist er die gezeigte Seite, geht je Schritt das Ereignis wie ohne Liste hinaus.
- Kein Ziel (leeres Feld, `-`, eine Nummer, die kein Eintrag ist): Der Pfeil ist blass, der Schritt wird ignoriert.
- Ist die gezeigte Seite eine mit Merkmal `2`, sendet Drehen wie ohne Liste `buttonPress2,<Pfeil>,button`: Nur der
  Adapter weiß, ob die Seite selbst weiterblättert.
- Ohne gültige Liste (Start) und auf einer Seite ohne Stelle gilt das alte Verhalten: je Seite ein Ereignis.
- Neue Liste (auch dieselbe Generation noch einmal) mit gleich vielen Einträgen und derselben Ebene, die Auswahl steht
  nicht auf einem Zusatzeintrag: Die Auswahl bleibt, die `<stelle>` zählt dabei nicht. Eine Anforderung, die unterwegs
  ist, geht nach 200 ms mit der neuen Generation neu hinaus. Sonst fällt die Auswahl auf die `<stelle>` der Liste: Ist
  eine Seite unterwegs, bleibt der Platzhalter stehen, sonst endet die Vorschau.
- Außerhalb der Vorschau nennt die `<stelle>` einer neuen Liste die gezeigte Seite, außer auf einer Seite ohne Feld 2.
- Eine Liste ohne Einträge gilt nie. Eine `<stelle>`, die kein Eintrag ist, heißt: keine Stelle.
- `pageType` mit einer Generation, die der Knob nicht hat: Die Seite gilt als Seite ohne Stelle, der Knob sendet einmal
  `event,pageList,<seine Generation>`.

![Blättern: Überschrift und Platzhalter](../Pictures/nsknob/web/seitenwahl-platzhalter.png)

Beispiele: `knob-pageList-ring.txt`, `-chain.txt` (offene Ebene mit Zusatzeinträgen), `-parts.txt` (drei Nachrichten),
`-update.txt` (geänderte Überschrift), `-overflow.txt` (100 Einträge, schickt der Adapter nie, nur zum Testen) und
`-events.txt`.

## Aufbau (`src-web/src/knob/`)

| Datei | Inhalt |
|---|---|
| `KnobEngine.ts` | Zustand, Bedienung, Zeiten, Ereignisse. Kein DOM, keine eigene Uhr (`tick(dt)`), deshalb ganz im Test prüfbar |
| `KnobRenderer.ts` | zeichnet den Zustand auf ein Canvas |
| `mount.ts`, `colors.ts` | Metallbahn, Kante, Schleier über dem Bild, Farbwahl, Punkt für Punkt |
| `motion.ts` | Bewegung des Rings, dieselben Zahlen wie `ringmotion.h` der Firmware |
| `follow.ts` | „Die Anzeige folgt dem Rad“: ungerundete Stelle je Anzeige, Raster, Toleranz für die Rückmeldung, dieselbe Rechnung wie `followTurn()` der Firmware |
| `popups.ts`, `popupDrawing.ts` | Rollladen, Timer, Lüfter, Regler, Auswahl: Zustand und Ereignisse, Zeichnung |
| `list.ts`, `listDrawing.ts` | Listen: Maße von Walze und Ellipse, Bewegung mit Dehnung, Umspringen und Lücke (`ListRoll`), Zeichnung für Seite und Auswahl-Popup |
| `listStore.ts` | Speicher einer Liste aus mehreren Nachrichten: Länge, bekannt / unbekannt, überschreiben, Grenze 48 |
| `pageList.ts` | Seitenliste: gültige und eintreffende Liste, Ersatz erst mit dem letzten Teil, Grenze 96, Pfeile eines Eintrags |
| `messages.ts`, `navigation.ts`, `saverEvents.ts` | Felder der Nachrichten, zwei Ziele je Richtung, Klick im Bildschirmschoner |
| `text.ts` | Schriften, Umbruch, Seiten von Meldungen, Umbruch der Namen einer Liste |
| `dial.ts` | Analoguhr: Grund aus Bild, Rand und Fassung, Farben aus dem Bild, Ausweichen vor den Zeigern, Kontrast der Temperatur |
| `images.ts` | Bild des Favoriten laden und prüfen, 148 × 132 für den Ring und 197 × 197 für die Analoguhr; Cover der Mediaseite 112 × 112 mit Speicher für vier |
| `chart.ts`, `chartDrawing.ts` | Diagramme: Lage auf dem Kreis, Skala, Raster und Kurve der Linie, Winkel der Torte, Drehen und Fangen, zurückgehaltene Werte (`ChartDeck`); Zeichnung mit Mittelfeld, Erhebung, Randschrift und Naht |
| `alarm.ts`, `alarmDrawing.ts` | Tresor: Kranz, Code, Eingabearten, Antwort des Adapters (`AlarmDeck`); Zeichnung, der feste Untergrund entsteht in `buildSafe()` in `mount.ts` |
| `slip.ts` | Schritte kurz vor einem Druck zählen nicht: die Stände vor den letzten Schritten (`SlipGuard`). Jeder Teil sagt mit `stand()`, was Drehen an ihm ändert |
| `qr.ts`, `qrDrawing.ts` | QR-Seite: Kodierung, Modulgröße, Überschrift, Schriftstufen und Umbruch der Werte; Zeichnung von Code und Einträgen. Schrift `assets/dejavu-sans-mono-700.woff2` (Lizenz in `public/licenses/`) |
| `media.ts` | Mediaseite: eigene Lautstärke und eigener Zustand mit Haltezeit, Position, Ebenen, Lauftext, Optionen |
| `KnobPanel.tsx` | Canvas, Eingaben, Hilfe, Hinweis ohne Verbindung |

Konstanten und Typen des Protokolls kommen aus `src/lib/types/knob.ts`, der gemeinsamen Datei mit dem Adapter.

**Nie ein Canvas auslesen** (`getImageData`, `toDataURL` …): Browser mit Schutz vor Fingerprinting (Firefox mit
`privacy.resistFingerprinting`, Tor, LibreWolf) liefern dabei bunte senkrechte Streifen statt des Bildes. Was Punkt
für Punkt gerechnet wird, entsteht in Arrays und geht nur mit `putImageData` hinaus, alles andere machen die
Mischmodi des Canvas. Derselbe Schutz meldet Englisch als Sprache und rundet Zeitstempel. Ein Test sucht danach.

## Die Anzeige folgt dem Rad

Grundregel der Firmware ab 0.0.19, im Zwilling dieselbe Rechnung (`follow.ts`): Überall, wo Drehen einen Wert stellt
und ein Bogen, eine Skala oder ein Ring ihn zeigt, dreht die Anzeige **um denselben Winkel wie das Rad**. Ein Schritt
des Drehgebers sind 6° (60 Schritte je Umdrehung). Eine Viertelumdrehung ändert die Füllung um 90°.

```
je   = (Maximum − Minimum) · 6 / Spanne        Wert je Schritt; Spanne = Winkel der Anzeige für den ganzen Bereich
p    = p ± je                                  ungerundete Stelle, sie wird gezeigt; an den Anschlägen genau Minimum / Maximum
Wert = Minimum + round((p − Minimum) / Raster) · Raster      angezeigte Zahl und gesendeter Wert
grob = Raster ≥ 2 · je                         tol = 0 bei grob, sonst max(je, Raster)
```

| Anzeige | Spanne | Wert je Schritt | Raster |
|---|---:|---|---|
| Licht: Helligkeit, Weißton, Sättigung | 270° | 2,22 | 1 |
| Licht: Farbkreis | 360° | 6° | 6° |
| Lautstärke der Mediaseite | 120° | 5 % | 1 % |
| Regler, jeder für sich | 270° | Bereich / 45 | Schrittweite |
| Lüfter | 270° für 0 bis zur höchsten Stufe | höchste Stufe / 45 | 1, ab 11 Stufen 5 |
| Heizung, Sollwert | 252° | Bereich / 42 | Stufe (Feld 18) |
| Rollladen: Position, Lamellen | 270° | 2,22 % | 5 % |
| Timer: Minuten | 360° = 60 Minuten | 1 Minute | 1 Minute |
| Analoguhr: Zahl am Zenitsymbol | 332° | Bereich · 6 / 332 | Schrittweite (Feld 92) |

- **Gesendet** wird nur ein geänderter gerundeter Wert, an den Anschlägen nichts. Takt (erster sofort, dann höchstens
  alle 250 ms, der letzte immer), Haltezeit und Vorgreifen sind unverändert.
- **Grobes Raster** (Lüfter mit wenigen Stufen, Rollladen in 5 %, Regler mit großer Schrittweite): Die Anzeige läuft
  beim Drehen stufenlos mit, der Wert rückt, sobald die nächste Stufe die nähere ist. 0,6 s nach dem letzten Schritt
  gleitet die Anzeige auf die Stufe.
- **Rückmeldung des Adapters:** In der Haltezeit (2,5 s) gilt keine Meldung. Danach bleibt die Anzeige stehen, solange
  der gemeldete Wert höchstens `tol` neben dem selbst gestellten liegt: der eigene Wert und Geräte, die leicht anders
  runden (34 statt 35). Die Zahl zeigt das Gemeldete. Erst bei größerer Abweichung gilt der gemeldete Wert, die
  Anzeige gleitet dorthin. Bei grobem Raster gilt nur genau der eigene Wert.
- **Ein und aus:** Unter 1 % bzw. Stufe 1 schaltet Drehen Licht und Lüfter aus, Hochdrehen aus „aus“ schaltet mit einem
  Schritt ein (Licht bei 1 %, Lüfter auf der ersten Stufe).
- **Ausnahmen:** alle Auswahlmenüs (Ring 3 Schritte je Platz, Seitenwahl 2, Optionen, Listen, Balken und Torte,
  Schalter der Analoguhr, Buttons und Text der Meldungen), die Sekunden des Timers und alles mit eingeschalteter
  [Dreh-Beschleunigung](#dreh-beschleunigung): Dann ist ein Schritt eine Stufe und die Anzeige steht auf dem Wert.
  Sein Drehtempo misst der Zwilling aus den Zeitstempeln der Eingaben.

**English:** Wherever turning sets a value and an arc, scale or ring shows it, the display turns by the same angle
as the wheel (6 degrees per step, 60 steps per turn): a quarter turn changes the arc by 90 degrees. Shown and sent is
the nearest value on the grid, the ends are met exactly. A report of the adapter that is at most one step or one
grid level beside the own value does not move the display. Menus and the turn acceleration are exceptions.

## Dreh-Beschleunigung

Wie die Zeigerbeschleunigung einer Maus: Wer schnell dreht, stellt einen Wert in größeren Schritten. **Ein** Wert von
0 bis 100 je Knob, er gilt überall, wo Drehen einen Wert stellt: Licht (Helligkeit, Weißton, Farbkreis, Sättigung),
Regler, Lüfter, Timer, Position und Lamellen, Sollwert der Heizung. Beim Auswählen (Ring, Optionen, Seitenwahl,
Buttons einer Meldung) wirkt er nie.

- **Einstellen:** Schieber „Dreh-Beschleunigung“ im Admin, Tab „NSPanel-Einstellungen“, in der Kachel des Knob unter
  den übrigen Knob-Einstellungen (beim Web-Panel auch im Dialog „Web-Panel bearbeiten“). Der Schieber schreibt direkt
  in den Datenpunkt `panels.<id>.cmd.knobAcceleration` (Zahl, 0 bis 100, Vorgabe 0). Es gibt nichts zu speichern und
  keinen Neustart: Der Adapter schickt dem Knob sofort ein neues `knobCfg`, die Seite bleibt stehen. Man kann also
  schieben, am Knob drehen und nachstellen. Der Datenpunkt lässt sich auch aus Skripten schreiben.
- **0 = aus:** [Die Anzeige folgt dem Rad](#die-anzeige-folgt-dem-rad). Das ist die Vorgabe.
- **Höhere Werte:** Ab einer Drehgeschwindigkeit von 35 − a/5 Schritten je Sekunde zählt ein Schritt mehrfach, bei 50
  z. B. doppelt ab 25 Schritten je Sekunde und höchstens 7-fach, bei 100 höchstens 12-fach. Langsamer als 15 Schritte
  je Sekunde bleibt es bei jeder Einstellung 1:1, feines Stellen geht immer. Der erste Schritt nach einer Pause zählt
  immer einfach.
- Mehrere Stufen laufen einzeln durch dieselbe Regel wie ein Schritt: Anschläge werden genau getroffen, der Lüfter
  schaltet mit dem ersten Schritt nur ein, das Raster (5er-Schritte, Stufe der Heizung) bleibt.
- `knobCfg` Feld 6 trägt den Wert. Fehlt das Feld, ist die Beschleunigung aus. Das Gerät braucht dafür Firmware 0.0.15.

**English:** Turn acceleration works like the pointer acceleration of a mouse: turning fast sets a value in bigger
steps. One value from 0 to 100 per knob, for everything where turning sets a value (light, sliders, fan, timer,
position and slats, target temperature), never where it selects. Set it with the slider "Turn acceleration" in the
admin, tab "NSPanel settings", in the tile of the knob below its other settings. The slider writes the state
`panels.<id>.cmd.knobAcceleration` directly: nothing to save, no restart, the knob gets the value at once and keeps
its page. 0 = off (default), every step counts once. Below 15 steps per second it is always 1:1. The device needs
firmware 0.0.15.

## Testen

- `npm test` in `src-web` spielt die Beispielnachrichten `scripts/examples/knob-*.txt` ein und prüft Zustände und
  gesendete Ereignisse. Ein Zufallstest bedient den Zwilling gegen einen Adapter, der verzögert antwortet: Kein
  Ereignis darf einen Eintrag einer anderen Seite treffen. Derselbe Test läuft auch mit einer Seitenliste: Dann ist
  außerdem nie mehr als eine Anforderung unterwegs.
- Von Hand: `http://localhost:4174/demo?mock=1&model=knob`, Nachrichten mit `window.__panel.dispatch('…')`,
  gesendete Ereignisse in `window.__panel.sent`.
- Bilder: `node scripts/screenshot.mjs --model knob --in scripts/examples/knob-cardGrid-6.txt --wait 4000`. Eigene
  Zeilen: `@turn <Schritte>`, `@press`, `@double`, `@hold`. Nach `@turn` mindestens `@sleep 350`, sonst zählt der Druck nicht
  für die neue Stelle. `--alarm-input 2` öffnet den Mock mit dieser Eingabeart des Tresors.
- Das Canvas trägt den Zustand als Attribute: `data-page` (`start`, `ready`, `saver`, `browse`, `page`, `light`,
  `shutter`, `timer`, `fan`, `slider`, `select`, `note`, `news`), `data-card`, `data-title`, `data-selected`, `data-level`, `data-look`, `data-loading`,
  `data-picture`, `data-saver` (`ring` oder `analog`, nur im Bildschirmschoner), `data-page-list` (Generation der
  Seitenliste, `0` = keine), `data-page-total` (Zahl ihrer Einträge), `data-page-selection` (Eintrag, auf dem die
  Seitenwahl steht, leer auf einer Seite ohne Stelle).
- Analoguhr: `knob-cfg-analog.txt` und `knob-screensaver-analog-*.txt` hintereinander einspielen. Der Vite-Server und
  `vite preview` liefern dazu auch die Wetterfotos des Pakets unter `/knobimg/w197-<name>-<8 Hex>.rgb`.

## Unterschiede zum Gerät

Stand: Firmware 0.0.25. Bedienung, Zeiten und Regeln sind dieselben, die Unterschiede liegen in der Zeichnung und in
dem, was nur ein Gerät hat.

| Thema | Gerät (Firmware 0.0.25) | Zwilling |
|---|---|---|
| Farbtiefe | 16 Bit | volle Farbtiefe |
| Auflösung | 240 × 240, Punkt für Punkt | Koordinaten des Displays, gezeichnet in der Auflösung des Bildschirms |
| Drehtempo für die Dreh-Beschleunigung | Zeitstempel der Abtastung des Drehgebers | Zeitstempel der Eingaben (Mausrad, Tasten), über mehrere Schritte gemittelt |
| Verbindung | Watchdog, `offline` | die WebSocket-Verbindung sagt, ob der Adapter da ist |
| Startbildschirm nach einem Druck | WLAN und IP | Verbindung, Name, Version und Topic |
| Licht-Popup | Namen der Farbtöne (nur in der Firmware, `knobCfg` kennt sie nicht), Option „Szenen“ | beides fehlt. Das Auswahl-Popup selbst gibt es, der Adapter kann es mit `pageType~popupInSel~…` öffnen |
| Timer | Hinweis „angehalten“ | fehlt, `knobCfg` hat dafür keinen Text |
| Analoguhr | Zeiger, Bögen, Lasche und Tafel Punkt für Punkt | in der Auflösung des Bildschirms, Randkante wie auf allen Seiten des Zwillings (Licht in der Kante) |
| Listen: Einträge | aus vorgerechneten Blöcken verkleinert kopiert | stufenlos in der Auflösung des Bildschirms gezeichnet, Icons zwischen den Rastgrößen dadurch schärfer |
| Tresor: Zeichnung | Streifen je Ziffer, Punkt für Punkt | in der Auflösung des Bildschirms, Gravur aus zwei versetzten Kopien |
| Tresor: Code im Speicher | wird nach dem Senden überschrieben | die Seite vergisst ihn, den Speicher räumt der Browser |
| Tresor: Eingabeart | Kommando `NluiKnobAlarmInput`, `knobCfg` Feld 8 liest sie bis 0.0.28 nicht | `knobCfg` Feld 8 (Vorgabe Tresor), im Mock auch `?alarmInput=` |
| Schritt vor dem Druck in der Seitenwahl, dahinter kam ein neuer Stand der gezeigten Seite | der neue Stand fehlt bis zur nächsten Nachricht | die Seite wird neu angefordert |
| Diagramme: Zeichnung | ein Durchgang über den Ring aus Tabellen, Randschrift als gebogene Maske | in der Auflösung des Bildschirms gezeichnet, Randschrift Zeichen für Zeichen gedreht |
| Diagramme: Fläche, Kante, Fassung | Torte mit den festen Farben des Entwurfs, Kante oben in der Farbe des Stücks nur außerhalb der Stücke | Fläche und Kante in der Farbe des Diagramms (Stil A2) wie auf allen Seiten des Zwillings |
| Diagramme: Überschrift von Balken und Linie | wandert beim Betreten aus der Seitenwahl ins Mittelfeld | blendet in der Seitenwahl groß aus und steht dann klein im Mittelfeld |
| Diagramme: Darstellungs-Schalter | `NluiKnobChartBar`, `NluiKnobChartLine`, `NluiKnobChartSeam` | gibt es nicht, die Vorgaben sind fest |
| Mehrere Browser am selben Zwilling | – | nur der bediente sieht die Seitenwahl, die anderen zeigen die Seite gleich betreten |
| Seitenliste: in der Vorschau legt sich etwas darüber (Popup vom Adapter) | die Vorschau bleibt darunter stehen | die Vorschau endet |
| Seitenliste: Überschrift, wenn der Inhalt eintrifft | blendet mit dem Bild neu ein | bleibt stehen, wenn die Seite dieselbe Überschrift hat |
| Seitenliste: unvollständiger Kopf von `pageList` | fehlende Felder gelten als 0 bzw. keine Stelle | die Nachricht wird verworfen |
