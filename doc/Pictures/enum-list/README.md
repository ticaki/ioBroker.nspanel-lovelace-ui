# Liste aus Räumen – Bilder und kurze Anleitung

## So legst du eine Akku-Übersicht an

1. Im Tab **Seitenkonfiguration** eine Grid- oder Entities-Seite öffnen und auf einen freien Platz klicken.
   Der Dialog öffnet sich im Reiter **Standard**.

   ![Neues Item im Reiter Standard](08-neu-standard.png)

2. Auf den Reiter **Spezial** wechseln. Bei **Art des Items** stehen die besonderen Arten zur Wahl:
   **Gerät mit Details**, **Alexa-Timer** und **Liste**. **Liste** wählen.

   ![Die Auswahl Art des Items im Reiter Spezial](09-spezial-auswahl.png)

3. Bei **Räume** steht schon **-alle-**: die Liste nimmt alle Räume. Wer nur bestimmte Räume will, klickt sie an
   (das ersetzt **-alle-**). Ein leeres Feld heißt: ohne Raum – jeder Datenpunkt mit passender Rolle.

   ![Die Räume zur Auswahl](02-raeume-auswahl.png)

4. **Inhalt** auf **Batterien** lassen. Die Sortierung ist dann fest „Aufsteigend“: der schwächste Akku kommt zuerst.
   Wer nur schwache Akkus sehen will, trägt bei **Max** z. B. `20` ein; „Batterie schwach“ zählt als 5, „in Ordnung“ als 100.
   **Max. Anzahl** `6` füllt genau eine Grid-Seite. Mit dem **Pfadfilter** nimmt die Liste nur Datenpunkte, deren ID passt.

   ![Die Liste mit Inhalt Batterien](01-liste-batterien.png)

5. **Übernehmen** und die Seitenkonfiguration **speichern**. Der Adapter startet neu und baut die Liste.

   ![Die Akku-Übersicht am Panel](06-panel-batterien.png)

## Andere Listen

- **Zahlen (gewählte Rollen)**: z. B. Rolle `value.temperature`, Sortierung absteigend, eigenes Symbol `thermometer`.
  Auf cardEntities steht rechts der Wert mit Einheit.

  ![Temperaturliste im Dialog](03-liste-zahlen.png)

- **Ein/Aus (gewählte Rollen)**: z. B. `sensor.window` und `sensor.door` mit **Min 1** – dann bleiben nur offene Fenster
  und Türen übrig (true = 1, false = 0).

  ![Ein/Aus-Liste im Dialog](04-liste-ein-aus.png)

  ![Temperaturen und offene Fenster am Panel](07-panel-temperaturen.png)

Im Seiteneditor steht eine Liste als „1: (Liste)“:

![Seiteneditor mit zwei Listen](05-seiteneditor.png)

Gut zu wissen: Jeder passende Datenpunkt wird ein Item mit dem Namen seines Geräts. Neue Geräte erscheinen erst nach einem
Neustart des Adapters. Welche Items zu sehen sind und in welcher Reihenfolge, wird bei jedem Aufruf der Seite festgelegt,
nicht während die Seite offen ist. Steht ein Gerät und sein Alias im Raum, hilft der **Pfadfilter** (z. B. `alias.0.*`).
Ein Tipp auf ein Item tut nichts.

## Prüftabelle

Aufgenommen mit dem Dev-Server-Profil `enumlist` (Testgeräte unter `0_userdata.0.enumtest`, Räume „Bad (Test)“,
„Küche (Test)“, „Flur (Test)“; das Thermometer steht in Küche und Flur).

| Bild | Szenario | Was Tim prüfen soll |
| --- | --- | --- |
| `08-neu-standard.png` | freier Platz auf `enumBattery` angeklickt | Reiter **Standard \| Spezial** statt der alten Radioknöpfe, **?** neben den Reitern, Standard-Felder wie bisher |
| `09-spezial-auswahl.png` | Reiter Spezial, Auswahl **Art des Items** aufgeklappt | nur die Arten der Seite (Gerät mit Details, Alexa-Timer, Liste); Vorauswahl Gerät mit Details |
| `01-liste-batterien.png` | Liste, Inhalt Batterien, drei Räume, Pfadfilter `0_userdata.0.*` | neuer Hinweistext „je passendem Datenpunkt …“, Feld **Pfadfilter** mit Hinweis und **?**, Sortierung gesperrt auf „Aufsteigend“, Hinweis unter Min (5/100), keine Symbol-/Farbfelder, kein Farbknopf |
| `02-raeume-auswahl.png` | neues Listen-Item, Feld Räume aufgeklappt | **-alle-** als Chip vorbelegt und als erster Eintrag der Liste, darunter die Räume mit übersetztem Namen |
| `11-raeume-leer.png` | neues Listen-Item, Chip **-alle-** entfernt | Feld leer ohne Fehler, Hinweis „Leer = keine Raum-Einschränkung …“; **Übernehmen** bleibt aktiv |
| `03-liste-zahlen.png` | Inhalt Zahlen, Rolle `value.temperature`, absteigend, Symbol `thermometer` | Rollenfeld (Typ Zahl), Symbol/Farbe wahr/unwahr, Knopf Farbeinstellungen |
| `04-liste-ein-aus.png` | Inhalt Ein/Aus, Rollen `sensor.window` + `sensor.door`, Min 1, eigene Farbe | Rollenfeld (Typ Wahrheitswert), Hinweis „true zählt als 1, false als 0“, Sortierung „Keine“ |
| `05-seiteneditor.png` | Seite `enumTemp` im Editor | Einträge heißen „1: (Liste)“, „2: (Liste)“ (das Warnzeichen kommt von zwei Panel-Modellen in der Testzuweisung) |
| `06-panel-batterien.png` | Web-Panel EU, Seite `enumBattery` | Reihenfolge: Türkontakt (lowbat = 5) → Heizung 8 → Thermometer 15 (lowbat des Thermometers weggelassen, nur einmal trotz zwei Räumen) → Rauchmelder 45 → Fenster Bad 82 → Bewegung 100; Fenster Küche (lowbat false = 100) auf Seite 2; Farben rot → grün |
| `07-panel-temperaturen.png` | Web-Panel EU, Seite `enumTemp` | Temperaturen absteigend mit °C; von Fenster/Tür nur das offene Fenster (Min 1) mit **„an“** rechts, Türkontakt (zu) ausgefiltert |
| `10-spezial-navigation.png` | cardThermo2 (nur Alexa-Timer möglich), vollständiges Navigations-Item mit Zielseite `main`, Reiter Spezial | Reiter Spezial ist offen, statt der Auswahl steht der Hinweis; **Übernehmen** bleibt aktiv (der Hinweis sperrt nichts); zurück auf Standard ist die Navigation unverändert |

Neu aufgenommen wegen der geänderten Art-Auswahl (Reiter statt Radioknöpfe), eingebunden in der Doku:
`../pageConfigDialoge/dialoge-01-pageitem.png`, `../device-page/admin-device-item.png`,
`../popupTimer/timer-04-alexa-timer.png`, `timer-05-alexa-wecker-bestimmt.png`, `timer-07-alexa-wecker-geloescht.png`,
`timer-09-eieruhr-item.png`.
