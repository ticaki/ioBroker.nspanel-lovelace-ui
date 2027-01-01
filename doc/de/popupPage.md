# Licht und Timer als Seite

Das Popup eines Lichts oder eines Timers lässt sich als **eigene Seite** verwenden. Das passt zum Beispiel für ein Panel am Bett, das die Leselampe ohne Umweg über eine Menü-Seite stellen soll. Es geht mit allen Panel-Modellen und mit dem [Web-Panel](WebPanel).

## Anlegen

1. Instanz-Einstellungen öffnen → Tab **Seitenkonfiguration**.
2. Seitentyp **Licht / Timer als Seite** wählen, im Feld **Neue Seite** einen Namen eintragen, **+** drücken.
3. **Licht oder Timer** auswählen. Möglich sind Lampen jeder Art, Steckdosen und Schalter (nur an und aus), Timer und Alexa-Timer.
4. Die Seite rechts den Panels zuweisen.

Die **Überschrift** wird zum Titel. Bleibt sie leer, steht dort der Name des Lichts oder Timers.

## Hinkommen und zurück

- Die Seite hat **keine Navigationspfeile** und liegt nicht im Blätterweg. Man erreicht sie als **Ziel** eines Seitenelements, eines Indikators im Screensaver oder einer Hardware-Taste.
- **X führt zur vorherigen Seite.** Gibt es keine, etwa nach dem Screensaver, führt X zur Hauptseite.
- **Als Startseite:** den Datenpunkt `cmd.mainNavigationPoint` des Panels auf diese Seite stellen. X führt dann weiter zur gewohnten Hauptseite.

## Screensaver

Nach der eingestellten Zeit ohne Berührung kommt wie auf jeder Seite der Screensaver. **Ein laufender Timer hält die Seite.** Die Zeit zählt erst, wenn er abgelaufen oder angehalten ist.

## Im Konfigurationsskript

```ts
const leselampe: ScriptConfig.PagePopupItem = {
    type: 'popupPage',
    uniqueName: 'leselampe',
    heading: 'Leselampe',
    items: [{ id: 'alias.0.Schlafzimmer.Leselampe' }],
};
```

Die Seite gehört in `subPages` und hat genau ein Element. `prev`, `next`, `home` und `parent` gibt es hier nicht.

## Wenn es nicht klappt

| Beobachtung | Ursache |
|---|---|
| Die Seite fehlt am Panel. | Es ist noch kein Licht oder Timer gewählt, oder das gewählte Gerät ist keins von beiden. Der Grund steht als Warnung im Log. |
| X führt zur Hauptseite statt zurück. | Die Seite wurde aus dem Screensaver geöffnet oder ist die Startseite. |
