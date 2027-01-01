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
- 3 Schritte je Platz in Ring, Menü und Buttons, 2 je Seite, 1 je Wert.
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
| `cardGrid`, `cardGrid2`, `cardGrid3`, `cardEntities`, `cardSchedule` | Ring, bis 8 Einträge geschlossen |
| `cardThermo2` | Thermostat |
| `cardMedia` | [Mediaplayer](#mediaplayer): Cover, Titel, Lautstärke, Optionen im Bogen |
| alle übrigen Karten, auch `cardThermo` | Ersatzseite, man kann nur weiterblättern |
| `popupLight` | Licht |
| `popupShutter`, `popupShutter2` | Rollladen |
| `popupTimer`, `popupFan`, `popupSlider` | Timer, Lüfter, bis zu drei Regler |
| `popupInSel`, `popupThermo` | gibt es am Knob nicht: kurzer Hinweis, dann `bExit` |
| `popupNotify` | Meldung im Stil der Schlagzeile, ein Icon steht darüber, Buttons unten |
| `popupNotify3` | große Meldung: Icon in der Mitte, gebogener Text, Buttons mit Icons oben |
| `knobCfg`, `timeout`, `dimmode` | Einstellungen, Abdunkeln |

![Popups und Meldungen](../Pictures/nsknob/web/popups.png)

### Rollladen, Timer, Lüfter, Regler

![Rollladen, Timer, Lüfter und Regler](../Pictures/nsknob/web/controls.png)

| Popup | öffnet | Drehen | Klick |
|---|---|---|---|
| Rollladen | Klick | wählt Auf, Stopp, Zu, Zusatztasten, Position, Lamellen | löst aus. „Position“ und „Lamellen“ öffnen das Stellen: Drehen verschiebt nur das Ziel (5 % je Schritt), erst der nächste Klick sendet. Langes Drücken oder 10 s Ruhe verwerfen |
| Timer | Klick | Minuten. Läuft er: wählt die Optionen | Optionen in der Reihenfolge Start, Pause, Fertig, Abbrechen, die erste ist vorgewählt. „Zeit“ stellt Minuten und Sekunden |
| Lüfter | Doppelklick | Stufe, unter 1 aus, ab 11 Stufen in 5er-Schritten | Optionen: An/Aus, jede Betriebsart |
| Regler | Doppelklick | Wert, ein Schritt = Schrittweite, nur ganze Zahlen | bei mehreren: Regler wählen |

- Vorgewählt ist beim Rollladen der weitere Weg: bis 50 % offen „Auf“, ab 51 % „Zu“. Ohne Position (z. B. ein Schloss)
  ist es immer die untere Taste „Zu“. Fehlt sie oder ist sie gesperrt: „Stopp“, sonst „Auf“.
- Nach einem Druck auf „Auf“ oder „Zu“ läuft die Auswahl von selbst auf „Stopp“, der zweite Druck hält an. Bei den
  Lamellentasten und den Zusatztasten springt nichts.
- Fährt der Rollladen schon, läuft die Auswahl ebenfalls auf „Stopp“: wenn sich die Position im frisch geöffneten Popup
  ändert, bevor jemand gedreht oder gedrückt hat, und wenn dasselbe Popup binnen 3 s nach einer Änderung wieder
  geöffnet wird. Ein anderer Wert beim Öffnen allein sagt nichts, er kann Stunden alt sein.
- Alle Werte stellen in der Vorgabe streng linear, ein Schritt ist eine Stufe, auch beim Licht. Schnelles Drehen
  macht nur dann größere Schritte, wenn der Nutzer die [Dreh-Beschleunigung](#dreh-beschleunigung) einschaltet.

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
Der Entwicklungsserver (`npm start`) liefert unter `/knobimg/` die Wetterbilder aus `templates/knob/`.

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
- **Zenitsymbol:** Symbol oben im Rand, darunter eine Lasche mit seinem Text. Ist sein Datenpunkt eine Zahl
  (`weatherUpdate` Feld 88 `number`), zeigt der Rand einen glatten Wertbogen, bei einem Schalter (`boolean`) zwei
  Bogenstücke rechts („an“) und links („aus“), von denen eines leuchtet. Umschalten blendet in 0,35 s über. Ohne
  Zenitsymbol steht oben die 12-Uhr-Marke, der Rand ist leer.
- **Drehen:** Am Zenitsymbol wählt man im Admin „Drehen: nur Dreh-State / Datenpunkt stellen“ (nur bei der
  Analoguhr, im Ring ist das Zenitsymbol der Ausgang aus dem Schoner).
  - „Datenpunkt stellen“ (Feld 92 über 0): Der Knob greift vor und meldet `event,rotate,<±n>,<wert>`, die erste Raste
    sofort, danach höchstens alle 250 ms. Zahl: eine Stufe je Raste (Schrittweite aus dem Datenpunkt, sonst 1 % des
    Bereichs), zuerst aufs Raster, am Anschlag ist Schluss, die Dreh-Beschleunigung gilt. Schalter: rechts an, links
    aus. 2,5 s nach der letzten eigenen Raste gilt wieder, was der Adapter schickt.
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
  Uhr auf einer ruhigen Fläche im Ton des Favoriten.

**English:** The analog clock is the second screensaver of the knob (firmware 0.0.16 or newer), the ring stays the
default. Choose it per panel in the admin next to the other knob settings ("Screensaver: ring with entries / analog
clock"). It shows the weather picture in full size with hour and minute hand, a date window and the value of the
favorite. The rim shows the value of the main icon: an arc for a number, two arc pieces for a switch. With "Turning:
set the datapoint" at the main icon the adapter writes its datapoint while you turn (number: step of the datapoint or
1 % of the range; switch: right = on, left = off); with "rotate state only" the knob only reports the steps in
`buttons.rotate`. Pressing leaves the screensaver. Entries "bottom" and indicators are not shown on the analog clock.

## Mediaplayer

Die Mediaseite `cardMedia` (Firmware ab 0.0.17, Schnittstelle in `10-mediaplayer.md` des Knob-Projekts). Der Knob
bekommt dieselbe Nachricht wie ein NSPanel, aber mit anderem Inhalt in einigen Feldern und vier Feldern mehr
(`src/lib/types/knob.ts`, `KNOB_MEDIA_FIELDS`): Überschrift = Name des Geräts (außer an der Seite steht ein eigener
Text), Titel und Interpret ganz und ohne angehängte Zeiten, kein Logo, in der Leiste keine Plätze mit Auswahlliste
(die nächsten rücken nach), dahinter Feld 59 Cover-Kennung, 60 Zustand, 61 Dauer und 62 Position in Sekunden. Immer
62 Felder.

| Ruhe, ohne Fokus | Lautstärke stellen | Auswahl | Auswahl, gedreht | Pause | kein Titel | „sofort auswählen“ |
|---|---|---|---|---|---|---|
| ![Ruhe](../Pictures/nsknob/web/media-ruhe.png) | ![Lautstärke](../Pictures/nsknob/web/media-lautstaerke.png) | ![Auswahl](../Pictures/nsknob/web/media-auswahl.png) | ![gedreht](../Pictures/nsknob/web/media-auswahl-gedreht.png) | ![Pause](../Pictures/nsknob/web/media-pause.png) | ![kein Titel](../Pictures/nsknob/web/media-kein-titel.png) | ![sofort](../Pictures/nsknob/web/media-sofort-lautstaerke.png) |

- **Ohne Fokus:** Cover als Kreis (112 px), oben der Name des Geräts, links und rechts die Zeiten, darunter Titel,
  Interpret und die Lautstärke. Keine Metallbahn, die Fläche hat den dunklen Ton der Akzentfarbe. Die Akzentfarbe ist
  die häufigste Farbe des Covers, gerechnet aus den Bildpunkten der geladenen Datei (jeder zweite, nur im Kreis), ohne
  Cover ein neutrales Blau.
- **Drehen ohne Fokus** stellt die Lautstärke: Skala oben am Rand, große Zahl auf dem abgedunkelten Cover, 4 s nach
  der letzten Raste ist beides wieder weg. 1 je Raste, mit der [Dreh-Beschleunigung](#dreh-beschleunigung) mehr.
  Gemeldet wird `buttonPress2,media,volumeSlider,<0–100>`, die erste Raste sofort, danach höchstens alle 250 ms. 2,5 s
  nach der letzten eigenen Raste gilt wieder die Lautstärke des Adapters. Ein Player ohne Lautstärke (Feld 19 leer):
  Drehen bewirkt nichts, die dritte Zeile fehlt.
- **Ein Druck** holt den Bogen mit den Optionen (derselbe wie bei Rollladen und Timer), das Cover schrumpft auf 74 px.
  In Ruhe stehen links „Zurück“, oben „Pause“ oder „Start“, rechts „Weiter“. Drei Rasten sind ein Platz, es geht
  endlos rundum. Wie in jedem Ring holt eine Drehung nach rechts den linken Nachbarn nach oben: rechts herum folgen
  Zurück, Zufall, Aus, die Plätze der Leiste von hinten nach vorn und Weiter. Ein Druck löst aus, die Auswahl bleibt
  stehen. Ein Doppelklick ist hier zwei Klicks.
- **Optionen:** Pause/Start `media-pause`, Weiter `media-next`, Zurück `media-back`, Zufall `media-shuffle` (nur wenn
  Feld 22 nicht leer ist), Aus `media-OnOff` (nicht bei `disable` in Feld 21), die Plätze der Leiste nach ihrem Typ:
  `button`, `switch`, `text`, `light`, `fan` senden `buttonPress2,<id>,button`; `number` öffnet den Regler, `timer` den
  Timer. Plätze mit Auswahlliste (`input_sel`) gibt es am Knob noch nicht.
- **Pause greift vor:** Symbol, Text, abgedunkeltes Cover und die stehende Position erscheinen sofort, die Felder 20
  und 60 des Adapters zählen danach 2,5 s lang nicht. Reagiert der Player nicht, springt die Anzeige zurück.
- **Position:** Der Knob zählt sie selbst weiter, solange es läuft, bis zur Dauer. Der Adapter schickt sie nur neu,
  wenn sie um mindestens 2 s von dem abweicht, was der Knob zählt (Spulen, Titelwechsel), einen Takt gibt es nicht.
  Der Fortschritt läuft in der Randkante von links unten über unten nach rechts unten, mit weißem Kopf. Ohne Dauer
  (Radio): keine Zeiten, kein Fortschritt.
- **Lauftext:** Titel (Feld 182 px) und Interpret (158 px) laufen nur, wenn sie zu breit sind, nacheinander: 2 s
  stehen, mit 24 px/s zum Ende, 2 s stehen, in 0,6 s zurück. An der Feldgrenze hart abgeschnitten, nie „…“. Solange
  gedreht wird oder die Lautstärke-Anzeige offen ist, stehen sie. Ein neuer Titel beginnt vorn.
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
Toolbar entries that open a selection list (speaker, playlist, favorites ...) do not appear on the knob yet. A long
press goes back one level. With "select at once" the page starts in the selection and the volume is an option right of
"next". The adapter fetches the cover of the player (alexa2, sonos, spotify-premium, squeezeboxrpc; JPEG or PNG, up to
5 MB), scales it to 112 x 112 and serves it to the knob; it is kept in memory only.

## Aufbau (`src-web/src/knob/`)

| Datei | Inhalt |
|---|---|
| `KnobEngine.ts` | Zustand, Bedienung, Zeiten, Ereignisse. Kein DOM, keine eigene Uhr (`tick(dt)`), deshalb ganz im Test prüfbar |
| `KnobRenderer.ts` | zeichnet den Zustand auf ein Canvas |
| `mount.ts`, `colors.ts` | Metallbahn, Kante, Schleier über dem Bild, Farbwahl, Punkt für Punkt |
| `motion.ts` | Bewegung des Rings, dieselben Zahlen wie `ringmotion.h` der Firmware |
| `popups.ts`, `popupDrawing.ts` | Rollladen, Timer, Lüfter, Regler: Zustand und Ereignisse, Zeichnung |
| `messages.ts`, `navigation.ts`, `saverEvents.ts` | Felder der Nachrichten, zwei Ziele je Richtung, Klick im Bildschirmschoner |
| `text.ts` | Schriften, Umbruch, Seiten von Meldungen |
| `dial.ts` | Analoguhr: Grund aus Bild, Rand und Fassung, Farben aus dem Bild, Ausweichen vor den Zeigern, Kontrast der Temperatur |
| `images.ts` | Bild des Favoriten laden und prüfen, 148 × 132 für den Ring und 197 × 197 für die Analoguhr; Cover der Mediaseite 112 × 112 mit Speicher für vier |
| `media.ts` | Mediaseite: eigene Lautstärke und eigener Zustand mit Haltezeit, Position, Ebenen, Lauftext, Optionen |
| `KnobPanel.tsx` | Canvas, Eingaben, Hilfe, Hinweis ohne Verbindung |

Konstanten und Typen des Protokolls kommen aus `src/lib/types/knob.ts`, der gemeinsamen Datei mit dem Adapter.

**Nie ein Canvas auslesen** (`getImageData`, `toDataURL` …): Browser mit Schutz vor Fingerprinting (Firefox mit
`privacy.resistFingerprinting`, Tor, LibreWolf) liefern dabei bunte senkrechte Streifen statt des Bildes. Was Punkt
für Punkt gerechnet wird, entsteht in Arrays und geht nur mit `putImageData` hinaus, alles andere machen die
Mischmodi des Canvas. Derselbe Schutz meldet Englisch als Sprache und rundet Zeitstempel. Ein Test sucht danach.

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
- **0 = aus:** Jeder Schritt zählt einfach. Das ist die Vorgabe.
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
  Ereignis darf einen Eintrag einer anderen Seite treffen.
- Von Hand: `http://localhost:4174/demo?mock=1&model=knob`, Nachrichten mit `window.__panel.dispatch('…')`,
  gesendete Ereignisse in `window.__panel.sent`.
- Bilder: `node scripts/screenshot.mjs --model knob --in scripts/examples/knob-cardGrid-6.txt --wait 4000`. Eigene
  Zeilen: `@turn <Schritte>`, `@press`, `@double`, `@hold`.
- Das Canvas trägt den Zustand als Attribute: `data-page` (`start`, `ready`, `saver`, `browse`, `page`, `light`,
  `shutter`, `timer`, `fan`, `slider`, `note`, `news`), `data-card`, `data-title`, `data-selected`, `data-level`, `data-look`, `data-loading`,
  `data-picture`, `data-saver` (`ring` oder `analog`, nur im Bildschirmschoner).
- Analoguhr: `knob-cfg-analog.txt` und `knob-screensaver-analog-*.txt` hintereinander einspielen. Der Vite-Server und
  `vite preview` liefern dazu auch die großen Wetterbilder des Pakets unter `/knobimg/w197-<name>-<8 Hex>.rgb`.

## Unterschiede zum Gerät

- Volle Farbtiefe statt 16 Bit.
- Analoguhr: Zeiger, Bögen, Lasche und Tafel sind in der Auflösung des Bildschirms gezeichnet, nicht Punkt für Punkt
  wie am Gerät. Die Randkante ist die des Zwillings (Licht in der Kante wie auf allen Seiten).
- Kein Watchdog: Ob der Adapter da ist, sagt die WebSocket-Verbindung.
- Nach einem Druck auf dem Startbildschirm stehen Verbindung, Name, Version und Topic, nicht WLAN und IP.
- Im Licht-Popup fehlen die Namen der Farbtöne. Sie stehen nur in der Firmware, `knobCfg` kennt sie nicht.
- Beim Timer fehlt der Hinweis „angehalten“, `knobCfg` hat dafür keinen Text.
- Hängen mehrere Browser am selben Zwilling, sieht nur der bediente die Seitenwahl. Für die anderen ist es ein
  Sprung, sie zeigen die Seite gleich betreten.
