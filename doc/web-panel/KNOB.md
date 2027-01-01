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
| `screensaver5` mit `weatherUpdate`, `time`, `date`, `statusUpdate` (Feld 7) | Bild mit Uhr, Ring aus Favorit (Platz 0), 5 Einträgen, 7 Indikatoren |
| `notify` | Schlagzeile, nur auf dem Bildschirmschoner |
| `cardGrid`, `cardGrid2`, `cardGrid3`, `cardEntities`, `cardSchedule` | Ring, bis 8 Einträge geschlossen |
| `cardThermo2` | Thermostat |
| alle übrigen Karten, auch `cardThermo` | Ersatzseite, man kann nur weiterblättern |
| `popupLight` | Licht-Popup |
| `popupNotify` | Meldung im Stil der Schlagzeile, ein Icon steht darüber, Buttons unten |
| `popupNotify3` | große Meldung: Icon in der Mitte, gebogener Text, Buttons mit Icons oben |
| `knobCfg`, `timeout`, `dimmode` | Einstellungen, Abdunkeln |

![Popups und Meldungen](../Pictures/nsknob/web/popups.png)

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

## Aufbau (`src-web/src/knob/`)

| Datei | Inhalt |
|---|---|
| `KnobEngine.ts` | Zustand, Bedienung, Zeiten, Ereignisse. Kein DOM, keine eigene Uhr (`tick(dt)`), deshalb ganz im Test prüfbar |
| `KnobRenderer.ts` | zeichnet den Zustand auf ein Canvas |
| `mount.ts`, `colors.ts` | Metallbahn, Kante, Schleier über dem Bild, Farbwahl, Punkt für Punkt |
| `motion.ts` | Bewegung des Rings, dieselben Zahlen wie `ringmotion.h` der Firmware |
| `messages.ts`, `navigation.ts`, `saverEvents.ts` | Felder der Nachrichten, zwei Ziele je Richtung, Klick im Bildschirmschoner |
| `text.ts` | Schriften, Umbruch, Seiten von Meldungen |
| `images.ts` | Bild des Favoriten laden und prüfen |
| `KnobPanel.tsx` | Canvas, Eingaben, Hilfe, Hinweis ohne Verbindung |

Konstanten und Typen des Protokolls kommen aus `src/lib/types/knob.ts`, der gemeinsamen Datei mit dem Adapter.

**Nie ein Canvas auslesen** (`getImageData`, `toDataURL` …): Browser mit Schutz vor Fingerprinting (Firefox mit
`privacy.resistFingerprinting`, Tor, LibreWolf) liefern dabei bunte senkrechte Streifen statt des Bildes. Was Punkt
für Punkt gerechnet wird, entsteht in Arrays und geht nur mit `putImageData` hinaus, alles andere machen die
Mischmodi des Canvas. Derselbe Schutz meldet Englisch als Sprache und rundet Zeitstempel. Ein Test sucht danach.

**Noch nicht entschieden, deshalb an einer Stelle gekapselt:**

| Punkt | Wo |
|---|---|
| Kennung einer doppelt belegten Navigation in den Feldern 6, 7, 12, 13 | `navigation.ts` |
| Licht-Popup bleibt dabei nach dem Timeout offen | Option `keepLightOpen` der `KnobEngine` |

## Testen

- `npm test` in `src-web` spielt die Beispielnachrichten `scripts/examples/knob-*.txt` ein und prüft Zustände und
  gesendete Ereignisse. Ein Zufallstest bedient den Zwilling gegen einen Adapter, der verzögert antwortet: Kein
  Ereignis darf einen Eintrag einer anderen Seite treffen.
- Von Hand: `http://localhost:4174/demo?mock=1&model=knob`, Nachrichten mit `window.__panel.dispatch('…')`,
  gesendete Ereignisse in `window.__panel.sent`.
- Bilder: `node scripts/screenshot.mjs --model knob --in scripts/examples/knob-cardGrid-6.txt --wait 4000`. Eigene
  Zeilen: `@turn <Schritte>`, `@press`, `@double`, `@hold`.
- Das Canvas trägt den Zustand als Attribute: `data-page` (`start`, `ready`, `saver`, `browse`, `page`, `light`,
  `note`, `news`), `data-card`, `data-title`, `data-selected`, `data-level`, `data-look`, `data-loading`,
  `data-picture`.

## Unterschiede zum Gerät

- Volle Farbtiefe statt 16 Bit.
- Kein Watchdog: Ob der Adapter da ist, sagt die WebSocket-Verbindung.
- Nach einem Druck auf dem Startbildschirm stehen Verbindung, Name, Version und Topic, nicht WLAN und IP.
- Im Licht-Popup fehlen die Namen der Farbtöne. Sie stehen nur in der Firmware, `knobCfg` kennt sie nicht.
- Hängen mehrere Browser am selben Zwilling, sieht nur der bediente die Seitenwahl. Für die anderen ist es ein
  Sprung, sie zeigen die Seite gleich betreten.
