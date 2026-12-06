# Liste aus Räumen

Ein Pageitem der Art **Liste** füllt eine Seite selbst: Du wählst einen oder mehrere **Räume** (die Räume aus dem Tab *Aufzählungen* von ioBroker), und der Adapter legt für jedes Gerät darin, das einen passenden Datenpunkt hat, ein eigenes Item an. So entsteht z. B. mit einem einzigen Eintrag eine **Akku-Übersicht** aller Batteriegeräte im Haus, eine Liste aller Temperaturen oder aller offenen Fenster.

Die Items der Liste sind **nur zum Ansehen**: Ein Tipp darauf tut nichts. Der Adapter baut die Liste **beim Start**; ein Gerät, das du danach anlegst oder einem Raum zuordnest, erscheint erst nach einem Neustart des Adapters. Die Reihenfolge wird bei **jedem Aufruf der Seite** neu sortiert.

Die Art **Liste** gibt es im Admin auf **cardGrid**, **cardGrid2**, **cardGrid3** und **cardEntities**. Im Konfigurationsskript heißt sie `list` (siehe [Abschnitt 9](#9-im-konfigurationsskript)).

Inhalt:
- [1. Das Item anlegen](#1-das-item-anlegen)
- [2. Räume](#2-räume)
- [3. Inhalt und Rollen](#3-inhalt-und-rollen)
- [4. Sortierung](#4-sortierung)
- [5. Min, Max und Max. Anzahl](#5-min-max-und-max-anzahl)
- [6. Welcher Name am Panel steht](#6-welcher-name-am-panel-steht)
- [7. Symbol und Farbe](#7-symbol-und-farbe)
- [8. Was am Panel passiert](#8-was-am-panel-passiert)
- [9. Im Konfigurationsskript](#9-im-konfigurationsskript)
- [Fallstricke](#fallstricke)

## 1. Das Item anlegen

1. Im Tab **Seitenkonfiguration** eine Grid- oder Entities-Seite wählen und auf einen freien Platz klicken. Es öffnet sich die [Pageitem-Konfiguration](PageConfig-Dialoge#1-pageitem-konfiguration).
2. Oben auf den Reiter **Spezial** wechseln und bei **Art des Items** **Liste** wählen (siehe [Art des Items](PageConfig-Dialoge#art-des-items-standard-oder-spezial)).
3. **Räume** und **Inhalt** wählen, bei Zahlen und Ein/Aus auch die **Rollen**.
4. **Übernehmen**, dann im Tab Seitenkonfiguration **Speichern**.

![Die Pageitem-Konfiguration mit dem Reiter Spezial und der Art Liste: drei Räume, Inhalt Batterien, die Sortierung fest aufsteigend, die Felder Min, Max und Max. Anzahl](../Pictures/enum-list/01-liste-batterien.png)

Im Seiteneditor steht so ein Eintrag als **„1: (Liste)“** — er belegt einen Platz, am Panel werden daraus so viele Items, wie der Adapter findet. Was hinter dem Eintrag steht, rückt am Panel entsprechend nach hinten.

![Der Seiteneditor einer Entities-Seite mit zwei Listen-Einträgen 1: (Liste) und 2: (Liste)](../Pictures/enum-list/05-seiteneditor.png)

## 2. Räume

| Feld | Bedeutung |
|---|---|
| **Räume** | Ein oder mehrere Räume (`enum.rooms.*`). Die Auswahl zeigt alle Räume, die der laufende Adapter kennt. Ohne Raum lässt sich das Item nicht übernehmen. |

![Die Auswahl der Räume ist aufgeklappt und zeigt die Räume der Installation](../Pictures/enum-list/02-raeume-auswahl.png)

Gesucht wird in jedem **Mitglied** der Räume: Ist das Mitglied selbst ein passender Datenpunkt, zählt es; ist es ein Gerät, Kanal oder Ordner, zählen die passenden Datenpunkte **darunter**. „Darunter“ heißt wirklich darunter: Ein Mitglied `…Akku` nimmt nicht den Datenpunkt `…Akku2` mit.

Steht ein Gerät in **zwei Räumen** (oder einmal als Gerät und einmal als einzelner Datenpunkt), bekommt es trotzdem nur **ein** Item.

## 3. Inhalt und Rollen

| Feld | Bedeutung |
|---|---|
| **Inhalt** | **Batterien**, **Zahlen (gewählte Rollen)** oder **Ein/Aus (gewählte Rollen)**. Ein Wechsel leert die Rollen. |
| **Rollen (Typ Zahl)** / **Rollen (Typ Wahrheitswert)** | Nur bei Zahlen und Ein/Aus: die Rollen der Datenpunkte, mehrere erlaubt. Die Auswahl zeigt alle Rollen, die es in deiner Installation bei Datenpunkten vom Typ `number` bzw. `boolean` gibt. Ohne Rolle lässt sich das Item nicht übernehmen. |

**Batterien** sucht Datenpunkte mit der Rolle `value.battery` (Typ Zahl, Ladestand in %) und die Warnungen `indicator.lowbat` und `indicator.maintenance.lowbat` (Typ Wahrheitswert). Hat ein Gerät **beides**, zeigt die Liste nur den Ladestand. Eine Warnung zählt wie ein Ladestand: **Batterie schwach (true) = 5 %**, **in Ordnung (false) = 100 %**.

**Zahlen** und **Ein/Aus** nehmen jeden Datenpunkt des passenden Typs mit einer der gewählten Rollen, z. B. `value.temperature` für eine Temperaturliste oder `sensor.window` und `sensor.door` für offene Fenster und Türen.

![Eine Liste mit Inhalt Zahlen, der Rolle value.temperature, absteigender Sortierung und dem Symbol thermometer](../Pictures/enum-list/03-liste-zahlen.png)

## 4. Sortierung

| Feld | Bedeutung |
|---|---|
| **Sortierung** | **Keine** (Reihenfolge der Räume und ihrer Mitglieder), **Aufsteigend** oder **Absteigend**. Batterien sind immer aufsteigend sortiert — der schwächste Akku steht vorn; das Feld ist dann gesperrt. |

Sortiert wird **beim Aufruf der Seite**, nicht während sie offen ist: Ändert sich ein Wert, springt das Item nicht um, erst beim nächsten Aufruf. Items **ohne Wert** stehen am Ende. Ein/Aus wird als 1 (ein) und 0 (aus) sortiert.

Sortiert werden nur die Items **dieser** Liste, und zwar auf ihren eigenen Plätzen. Andere Items der Seite bleiben stehen; zwei Listen auf einer Seite werden jede für sich sortiert.

## 5. Min, Max und Max. Anzahl

| Feld | Bedeutung |
|---|---|
| **Min** | Ein Item wird nur gezeigt, wenn sein Wert **mindestens** so groß ist. Leer = keine untere Grenze. |
| **Max** | Ein Item wird nur gezeigt, wenn sein Wert **höchstens** so groß ist. Leer = keine obere Grenze. |
| **Max. Anzahl** | Höchstens so viele Items dieser Liste — nach Filter und Sortierung die ersten. Leer = alle. Mit **6** füllt eine Akku-Liste genau eine cardGrid-Seite mit den sechs schwächsten Akkus. |

Verglichen wird mit dem **Wert** des Datenpunkts:

- Zahlen und Ladestand: der Zahlenwert,
- Ein/Aus: **true = 1**, **false = 0** — mit **Min 1** zeigt die Liste nur, was „ein“ ist, z. B. nur offene Fenster,
- Batterie-Warnung: **schwach = 5**, **in Ordnung = 100** — mit **Max 20** zeigt eine Akku-Liste alle Akkus unter 20 % und alle Geräte, die „Batterie schwach“ melden.

Ein Item **ohne Wert** wird nie ausgefiltert. Die Grenzen gelten laufend: Fällt ein Akku unter Max, erscheint er beim nächsten Neuzeichnen der Seite; die Reihenfolge ändert sich erst beim nächsten Aufruf ([Abschnitt 4](#4-sortierung)).

![Eine Ein/Aus-Liste mit den Rollen sensor.window und sensor.door, Min 1 und eigenen Symbolen für offen und geschlossen](../Pictures/enum-list/04-liste-ein-aus.png)

## 6. Welcher Name am Panel steht

Jedes Item zeigt den Namen seines **Geräts**, in der Sprache des Systems. Das Gerät ermittelt der Adapter so:

1. **Adapter mit bekannter Gerätestufe** (z. B. Shelly, Sonoff, zigbee2mqtt, Homematic, HomematicIP — dieselben wie bei [Gerät mit Details](deviceDetails)): Liegt das Raum-Mitglied unterhalb eines Geräts, nimmt er das Gerät auf dieser Stufe, z. B. `shelly.0.<gerät>` auch dann, wenn nur `shelly.0.<gerät>.sensor` im Raum steht.
2. **Das Mitglied ist selbst das Gerät oder liegt darüber:** der Name des Mitglieds.
3. **Alle anderen Adapter:** von dem Datenpunkt aus nach oben das erste Objekt vom Typ **Gerät**, sonst der nächste **Kanal** oder **Ordner** — nie die Instanz (`adapter.0`) und nie ein `meta`-Objekt. Findet er nichts, steht der Name des Mitglieds da.

Hat ein Objekt keinen Namen, steht der letzte Teil seiner ID da.

## 7. Symbol und Farbe

**Batterien** haben ein festes Aussehen: Das Symbol zeigt den Ladestand (leer, 10 % … 90 %, voll), die Farbe geht von **rot (10 % und weniger)** nach **grün (50 % und mehr)**. Auf cardEntities steht rechts der Wert mit `%`. Eigene Symbole und Farben gibt es dafür nicht.

**Zahlen** und **Ein/Aus** nehmen Symbol und Farbe aus den Feldern **Bedingung ist wahr** und **Bedingung ist unwahr** des Dialogs (siehe [Symbol und Farbe](PageConfig-Dialoge#symbol-und-farbe-für-wahr-und-unwahr)) und aus den [Farboptionen](PageConfig-Dialoge#6-farboptionen) mit Farbverlauf. Ohne eigenes Symbol steht `numeric` (Zahlen) bzw. `toggle-switch` (Ein/Aus) da. Zahlen zeigen auf cardEntities rechts den Wert mit der Einheit des Datenpunkts, Ein/Aus nur Symbol und Farbe.

Auf Grid-Seiten zeigt eine Fläche Symbol und Namen, keinen Wert.

## 8. Was am Panel passiert

![Eine Akku-Übersicht auf einer cardGrid-Seite: vorn die Geräte mit schwacher Batterie in Rot, danach Orange und Grün, sortiert nach Ladestand](../Pictures/enum-list/06-panel-batterien.png)

Die Akku-Liste aus [Abschnitt 1](#1-das-item-anlegen) auf einer **cardGrid**: Der Türkontakt meldet „Batterie schwach“ und zählt als 5 %, die Heizung hat 8 %, das Thermometer 15 % (es hat auch eine Warnung, gezeigt wird aber der Ladestand). Ganz hinten stehen die vollen Akkus; ein siebtes Gerät steht auf der nächsten Seite.

![Eine cardEntities-Seite mit einer Temperaturliste (absteigend, mit Wert und Einheit) und darunter einer Ein/Aus-Liste, die nur das offene Fenster zeigt](../Pictures/enum-list/07-panel-temperaturen.png)

Zwei Listen auf einer **cardEntities**: oben die Temperaturen absteigend, darunter die Ein/Aus-Liste mit **Min 1** — von Fenster und Tür ist nur das offene Fenster übrig.

- Ein Tipp auf ein Item tut nichts.
- Passen nicht alle Items auf eine Seite, blättert die Seite wie gewohnt ([Blättern](pageMenu#7-blättern-der-seitenelemente)).
- Findet der Adapter für eine Liste keinen Datenpunkt, steht im Log `List item in <Seite>: no states found in <Räume>`.

## 9. Im Konfigurationsskript

Im Skript ist eine Liste ein PageItem mit leerer `id`, den Räumen in `enums` und den Einstellungen in `list`:

```ts
{
    id: '',
    enums: ['enum.rooms.wohnzimmer', 'enum.rooms.kueche'],
    list: {
        kind: 'battery', // 'battery' | 'number' | 'boolean'
        // roles: ['value.temperature'], // nur bei number / boolean
        // sort: 'desc',                 // nur bei number / boolean
        maxValue: 20,
        maxItems: 6,
    },
},
```

`icon`, `icon2`, `onColor`, `offColor` und `colorScale` gelten wie bei anderen Items, aber nur für `number` und `boolean`.

## Fallstricke

**Neue Geräte erscheinen erst nach einem Neustart.** Die Liste entsteht beim Start des Adapters. Wer einem Raum ein Gerät hinzufügt, startet den Adapter neu (oder speichert die Seitenkonfiguration).

**Der Raum muss das Gerät enthalten, nicht nur der Name passen.** Gesucht wird ausschließlich in den Mitgliedern der gewählten Räume (Tab *Aufzählungen*). Ein Gerät ohne Raum fehlt in der Liste.

**Räume und Rollen lädt der Dialog vom laufenden Adapter.** Ist die Instanz aus, zeigt der Dialog „Der Adapter antwortet nicht – Räume und Rollen können nicht geladen werden. Instanz starten.“ und die Auswahl bleibt leer; schon gewählte Räume und Rollen bleiben erhalten.

**Batterie-Warnungen zählen als 5 und 100.** Eine Akku-Liste mit **Min 10** blendet deshalb alle Geräte mit „Batterie schwach“ aus — für „nur schwache Akkus“ **Max** setzen, nicht Min.

**Die Sortierung springt nicht, während die Seite offen ist.** Erst beim nächsten Aufruf der Seite stehen die Items in neuer Reihenfolge.
