# Liste aus Räumen

Ein Pageitem der Art **Liste** füllt eine Seite selbst: Der Adapter legt **je passendem Datenpunkt** ein eigenes Item an, **beschriftet mit dem Namen seines Geräts** — in **allen Räumen** (Standard), in gewählten **Räumen** (die Räume aus dem Tab *Kategorien* von ioBroker) oder ganz ohne Raum-Einschränkung. So entsteht z. B. mit einem einzigen Eintrag eine **Akku-Übersicht** aller Batteriegeräte im Haus, eine Liste aller Temperaturen oder aller offenen Fenster.

Die Items der Liste sind **nur zum Ansehen**: Ein Tipp darauf tut nichts. Der Adapter baut die Liste **beim Start**; ein Gerät, das du danach anlegst oder einem Raum zuordnest, erscheint erst nach einem Neustart des Adapters. Welche Items zu sehen sind und in welcher Reihenfolge, legt die Seite **bei jedem Aufruf** neu fest (auch beim Zurückkehren nach einem Popup oder dem Bildschirmschoner).

Die Art **Liste** gibt es im Admin auf **cardGrid**, **cardGrid2**, **cardGrid3**, **cardEntities** und **cardSchedule**. Im Konfigurationsskript heißt sie `list` (siehe [Abschnitt 9](#9-im-konfigurationsskript)).

Inhalt:
- [1. Das Item anlegen](#1-das-item-anlegen)
- [2. Räume](#2-räume)
  - [Pfadfilter](#pfadfilter)
- [3. Inhalt und Rollen](#3-inhalt-und-rollen)
- [4. Sortierung](#4-sortierung)
- [5. Min, Max und Max. Anzahl](#5-min-max-und-max-anzahl)
- [6. Welcher Name am Panel steht](#6-welcher-name-am-panel-steht)
- [7. Symbol und Farbe](#7-symbol-und-farbe)
- [8. Was am Panel passiert](#8-was-am-panel-passiert)
- [9. Im Konfigurationsskript](#9-im-konfigurationsskript)
- [Fallstricke](#fallstricke)

## 1. Das Item anlegen

1. Im Tab **Seitenkonfiguration** eine Grid-, Entities- oder Schedule-Seite wählen und auf einen freien Platz klicken. Es öffnet sich die [Pageitem-Konfiguration](PageConfig-Dialoge#1-pageitem-konfiguration).
2. Oben auf den Reiter **Spezial** wechseln und bei **Art des Items** **Liste** wählen (siehe [Art des Items](PageConfig-Dialoge#art-des-items-standard-oder-spezial)).
3. **Inhalt** wählen, bei Zahlen und Ein/Aus auch die **Rollen**. Bei **Räume** steht schon **-alle-**; wer nur bestimmte Räume will, wählt sie dort.
4. **Übernehmen**, dann im Tab Seitenkonfiguration **Speichern**.

![Die Pageitem-Konfiguration mit dem Reiter Spezial und der Art Liste: drei Räume, Inhalt Batterien, die Sortierung fest aufsteigend, Pfadfilter und die Felder Min, Max und Max. Anzahl](../Pictures/enum-list/01-liste-batterien.png)

Im Seiteneditor steht so ein Eintrag als **„1: (Liste)“** — er belegt einen Platz, am Panel werden daraus so viele Items, wie der Adapter Datenpunkte findet. Was hinter dem Eintrag steht, rückt am Panel entsprechend nach hinten.

![Der Seiteneditor einer Entities-Seite mit zwei Listen-Einträgen 1: (Liste) und 2: (Liste)](../Pictures/enum-list/05-seiteneditor.png)

## 2. Räume

| Feld | Bedeutung |
|---|---|
| **Räume** | **-alle-** (Standard bei einem neuen Item): die Mitglieder aller Räume (`enum.rooms.*`). Ein oder mehrere **einzelne Räume**: nur deren Mitglieder. **Leer**: keine Raum-Einschränkung — jeder Datenpunkt der Installation mit passender Rolle, eingrenzbar mit dem [Pfadfilter](#pfadfilter). Die Auswahl zeigt **-alle-** und alle Räume, die der laufende Adapter kennt. |

![Die Auswahl der Räume ist aufgeklappt: oben der feste Eintrag -alle-, darunter die Räume der Installation](../Pictures/enum-list/02-raeume-auswahl.png)

**-alle-** und einzelne Räume schließen sich aus: Wer **-alle-** wählt, ersetzt die einzelnen Räume; wer einen Raum wählt, ersetzt **-alle-**. Ein leeres Feld ist erlaubt und heißt „ohne Raum“ — darunter steht dann der Hinweis „Leer = keine Raum-Einschränkung …“. Listen, die schon einzelne Räume haben, bleiben, wie sie sind.

![Das Feld Räume ist leer, darunter der Hinweis, dass die Liste dann jeden Datenpunkt mit passender Rolle nimmt](../Pictures/enum-list/11-raeume-leer.png)

**Räume anlegen und Geräte zuordnen** geschieht in ioBroker selbst, nicht im Adapter: im Tab **Kategorien** unter **Räume** einen Raum anlegen und Geräte, Kanäle oder einzelne Datenpunkte aus dem Objektbaum hineinziehen — oder im Tab **Objekte** in der Spalte **Raum** den Raum eintragen. Alles, was so einem Raum zugeordnet ist, heißt **Mitglied** des Raums.

Bei **-alle-** und einzelnen Räumen wird in jedem Mitglied gesucht: Ist das Mitglied selbst ein passender Datenpunkt, zählt es; ist es ein Gerät, Kanal oder Ordner, zählen die passenden Datenpunkte **darunter**. „Darunter“ heißt wirklich darunter: Ein Mitglied `…Akku` nimmt nicht den Datenpunkt `…Akku2` mit.

Ohne Raum zählt jeder Datenpunkt mit passender Rolle, sortiert nach seiner ID; den Namen ermittelt die Liste dann vom Datenpunkt aus ([Abschnitt 6](#6-welcher-name-am-panel-steht)).

Steht ein Datenpunkt über **zwei Räume** (oder einmal als Gerät und einmal als einzelner Datenpunkt) mehrfach in der Auswahl, zählt **jeder Datenpunkt nur einmal**. Hat ein Gerät dagegen **zwei passende Datenpunkte**, entstehen zwei Items mit demselben Namen (siehe [Fallstricke](#fallstricke)).

### Pfadfilter

| Feld | Bedeutung |
|---|---|
| **Pfadfilter** | Nur Datenpunkte, deren ID zu dem Muster passt. `*` steht für beliebige Zeichen, z. B. `alias.0.*` für alle Aliase oder `zigbee.0.*` für alle Geräte einer zigbee-Instanz. Die ganze ID muss passen. Leer = alle Datenpunkte (Standard). |

Der Filter wirkt beim Erzeugen der Liste. Typischer Fall: Im Raum stehen ein Gerät **und** sein Alias — ohne Filter erscheint es zweimal, mit `alias.0.*` nur der Alias. Ohne Raum ist der Pfadfilter der Weg, die Liste einzugrenzen, z. B. auf `zigbee.0.*`.

## 3. Inhalt und Rollen

| Feld | Bedeutung |
|---|---|
| **Inhalt** | **Batterien**, **Zahlen (gewählte Rollen)** oder **Ein/Aus (gewählte Rollen)**. Ein Wechsel leert die Rollen. |
| **Rollen (Typ Zahl)** / **Rollen (Typ Wahrheitswert)** | Nur bei Zahlen und Ein/Aus: die Rollen der Datenpunkte, mehrere erlaubt. Die Auswahl zeigt alle Rollen, die es in deiner Installation bei Datenpunkten vom Typ `number` bzw. `boolean` gibt; Tippen im Feld filtert die Liste. Ohne Rolle lässt sich das Item nicht übernehmen. |

Rolle und Typ eines Datenpunkts siehst du im Tab **Objekte** in den Spalten **Rolle** und **Typ** (bzw. in den Eigenschaften des Datenpunkts).

**Batterien** sucht
- Datenpunkte mit der Rolle `value.battery` vom Typ **Zahl** (Ladestand in %) und
- die Warnungen `indicator.lowbat` und `indicator.maintenance.lowbat` vom Typ **Wahrheitswert**.

Hat ein Gerät **beides**, zeigt die Liste nur den Ladestand. Gemeint ist das Gerät, zu dem der Datenpunkt gehört — liegt ein ganzer Ordner mit mehreren Geräten im Raum, behält jedes Gerät seine eigene Warnung. Eine Warnung zählt wie ein Ladestand: **Batterie schwach (true) = 5 %**, **in Ordnung (false) = 100 %**. Datenpunkte mit anderer Rolle oder anderem Typ fehlen — wer einen Akku nicht findet, prüft zuerst Rolle und Typ.

**Zahlen** und **Ein/Aus** nehmen jeden Datenpunkt des passenden Typs mit einer der gewählten Rollen, z. B. `value.temperature` für eine Temperaturliste oder `sensor.window` und `sensor.door` für offene Fenster und Türen. Ein Kontakt, der als **Zahl** gespeichert ist (z. B. 0 = zu, 1 = offen), gehört unter **Zahlen**, nicht unter Ein/Aus.

Wähle die Rollen **so genau wie möglich**: Allgemeine Rollen wie `state` oder `switch` kommen in vielen Datenpunkten vor und machen die Liste schnell sehr lang.

![Eine Liste mit Inhalt Zahlen, der Rolle value.temperature, absteigender Sortierung und dem Symbol thermometer](../Pictures/enum-list/03-liste-zahlen.png)

## 4. Sortierung

| Feld | Bedeutung |
|---|---|
| **Sortierung** | **Keine**, **Aufsteigend** oder **Absteigend**. Batterien sind immer aufsteigend sortiert — der schwächste Akku steht vorn; das Feld ist dann gesperrt. |

**Keine** heißt: in der Reihenfolge der gewählten Räume und ihrer Mitglieder, innerhalb eines Mitglieds alphabetisch nach der ID des Datenpunkts.

Sortiert wird **beim Aufruf der Seite** — auch beim Zurückkehren auf die Seite nach einem Popup oder dem Bildschirmschoner. Dazwischen springt nichts: Ändert sich ein Wert, bleibt das Item an seinem Platz bis zum nächsten Aufruf. Items **ohne Wert** stehen am Ende. Ein/Aus wird als 1 (ein) und 0 (aus) sortiert.

Sortiert werden nur die Items **dieser** Liste, und zwar auf ihren eigenen Plätzen. Andere Items der Seite bleiben stehen; zwei Listen auf einer Seite werden jede für sich sortiert.

## 5. Min, Max und Max. Anzahl

| Feld | Bedeutung |
|---|---|
| **Min** | Ein Item wird nur gezeigt, wenn sein Wert **mindestens** so groß ist. Leer = keine untere Grenze. |
| **Max** | Ein Item wird nur gezeigt, wenn sein Wert **höchstens** so groß ist. Leer = keine obere Grenze. |
| **Max. Anzahl** | Höchstens so viele Items dieser Liste — nach Filter und Sortierung die ersten. Leer = alle. Mit **6** füllt eine Akku-Liste genau eine cardGrid-Seite mit den sechs schwächsten Akkus. |

Verglichen wird mit dem **Wert** des Datenpunkts:

- Zahlen und Ladestand: der Zahlenwert,
- Ein/Aus: **true = 1**, **false = 0** — mit **Min 1** zeigt die Liste nur, was „ein“ ist, z. B. nur offene Fenster. Manche Adapter melden bei Kontakten **true = geschlossen**; dann zeigt **Max 0** die offenen,
- Batterie-Warnung: **schwach = 5**, **in Ordnung = 100** — mit **Max 20** zeigt eine Akku-Liste alle Akkus unter 20 % und alle Geräte, die „Batterie schwach“ melden.

Ein Item **ohne Wert** wird nie ausgefiltert. Wie die Sortierung werden auch Min, Max und Max. Anzahl **beim Aufruf der Seite** angewendet — auch beim Zurückkehren nach einem Popup oder dem Bildschirmschoner. Dazwischen kommen keine Items dazu und verschwinden keine; die angezeigten Werte, Symbole und Farben ändern sich aber weiter. Fällt ein Akku unter Max, ist er beim nächsten Aufruf der Seite dabei.

![Eine Ein/Aus-Liste mit den Rollen sensor.window und sensor.door, Min 1 und eigenen Symbolen für offen und geschlossen](../Pictures/enum-list/04-liste-ein-aus.png)

## 6. Welcher Name am Panel steht

Jedes Item zeigt den Namen seines **Geräts**, in der Sprache des Systems. Das Gerät ermittelt der Adapter so:

1. **Adapter mit eigener Maske** — z. B. **shelly**, **zigbee2mqtt**, **hm-rpc**, **hmip**, **matter** oder **alexa2**, dieselben wie bei [Gerät mit Details – Adapter mit eigener Maske](deviceDetails#adapter-mit-eigener-maske); die Maske kennt die Stufe, auf der die Geräte liegen: Liegt das Raum-Mitglied unterhalb eines Geräts, nimmt er das Gerät auf dieser Stufe, z. B. `shelly.0.<gerät>` auch dann, wenn nur `shelly.0.<gerät>.sensor` im Raum steht. Ist das Mitglied selbst das Gerät oder liegt es darüber (z. B. ein ganzer Ordner), steht der Name des Mitglieds da.
   Ohne Raum ist der Datenpunkt selbst das Mitglied: Die Liste nimmt das Gerät auf der Stufe der Maske.
2. **Alle anderen Adapter:**
   - Ist das Mitglied selbst ein Objekt vom Typ **Gerät**, steht sein Name da.
   - Sonst sucht er vom Datenpunkt aus nach oben das erste Objekt vom Typ **Gerät**. Liegt dieses Gerät **unterhalb** des Mitglieds (das Mitglied ist z. B. ein Ordner mit vielen Geräten), steht der Name des Mitglieds da, sonst der des Geräts.
   - Gibt es kein Gerät, nimmt er den nächsten **Kanal** oder **Ordner** über dem Datenpunkt.
   - Nie die Instanz (`adapter.0`) und nie ein `meta`-Objekt. Findet er nichts, steht der Name des Mitglieds da.

Bei manchen Adaptern steht der Name in einem eigenen Datenpunkt des Geräts — bei **homepilot20** in `name` (z. B. „Küche“ statt „DuoFern-Rohrmotor: Küche (Device ID 2)“). Dann nimmt die Liste diesen Text, wie die Detailseite auch; ist er leer, gilt der Name des Objekts. Hat ein Objekt keinen Namen, steht der letzte Teil seiner ID da.

## 7. Symbol und Farbe

**Batterien** haben ein festes Aussehen: Das Symbol zeigt den Ladestand (leer, 10 % … 90 %, voll), die Farbe geht von **rot (10 % und weniger)** nach **grün (50 % und mehr)**. Auf cardEntities und cardSchedule steht rechts der Wert mit `%`. Bei Geräten, die nur „Batterie schwach“ melden, steht dort **5 %** bzw. **100 %** — das ist keine Messung, sondern die Warnung. Eigene Symbole und Farben gibt es für Batterien nicht.

**Zahlen** und **Ein/Aus** nehmen Symbol und Farbe aus den Feldern **Bedingung ist wahr** und **Bedingung ist unwahr** des Dialogs (siehe [Symbol und Farbe](PageConfig-Dialoge#symbol-und-farbe-für-wahr-und-unwahr)) und aus den [Farboptionen](PageConfig-Dialoge#6-farboptionen). Ohne eigenes Symbol steht `numeric` (Zahlen) bzw. `toggle-switch` (Ein/Aus) da.

- Bei **Zahlen** gilt jeder Wert **ungleich 0** als „wahr“ und **0** als „unwahr“ — eine Temperatur von genau 0 °C bekommt also Symbol und Farbe von „unwahr“. Soll die Farbe dem Wert folgen, in den Farboptionen den **Farbverlauf** einschalten.
- Auf cardEntities und cardSchedule zeigen Zahlen rechts den Wert mit **einer Nachkommastelle** und der Einheit des Datenpunkts, Ein/Aus den Zustand als Text (**an** / **aus** in der Sprache des Systems).

Auf Grid-Seiten zeigt eine Fläche Symbol und Namen, keinen Wert.

## 8. Was am Panel passiert

![Eine Akku-Übersicht auf einer cardGrid-Seite: vorn die Geräte mit schwacher Batterie in Rot, danach Orange und Grün, sortiert nach Ladestand](../Pictures/enum-list/06-panel-batterien.png)

Die Akku-Liste aus [Abschnitt 1](#1-das-item-anlegen) auf einer **cardGrid**: Der Türkontakt meldet „Batterie schwach“ und zählt als 5 %, die Heizung hat 8 %, das Thermometer 15 % (es hat auch eine Warnung, gezeigt wird aber der Ladestand). Ganz hinten stehen die vollen Akkus; ein siebtes Gerät steht auf der nächsten Seite.

![Eine cardEntities-Seite mit einer Temperaturliste (absteigend, mit Wert und Einheit) und darunter einer Ein/Aus-Liste, die nur das offene Fenster mit dem Text an zeigt](../Pictures/enum-list/07-panel-temperaturen.png)

Zwei Listen auf einer **cardEntities**: oben die Temperaturen absteigend, darunter die Ein/Aus-Liste mit **Min 1** — von Fenster und Tür ist nur das offene Fenster übrig, rechts mit seinem Zustand.

- Ein Tipp auf ein Item tut nichts.
- Passen nicht alle Items auf eine Seite, blättert die Seite wie gewohnt ([Blättern](pageMenu#7-blättern-der-seitenelemente)).
- Findet der Adapter für eine Liste **keinen** Datenpunkt, steht im Log `List item in <Seite>: no states found in <Räume>`, und die Liste belegt am Panel keinen Platz.
- Filtern Min, Max oder der Pfadfilter **alle** Items aus, zeigt die Liste ebenfalls nichts — dann steht nichts im Log.

## 9. Im Konfigurationsskript

Im Skript ist eine Liste ein PageItem mit leerer `id`, den Räumen in `enums` und den Einstellungen in `list`. Die Räume:

| Skript | Admin | Bedeutung |
|---|---|---|
| `list: { …, allRooms: true }` | **-alle-** | Mitglieder aller Räume (`enums` zählt dann nicht) |
| `enums: ['enum.rooms.…', …]` | einzelne Räume | nur diese Räume |
| `enums` weglassen oder `[]` | leer | keine Raum-Einschränkung — jeder Datenpunkt mit passender Rolle |

`allRooms` ist ein eigenes Feld statt eines Sonderwerts in `enums`: `enums` bleibt eine reine Liste von Raum-IDs wie bisher, alte Skripte gelten unverändert, und ein leeres `enums` heißt im Skript dasselbe wie das leere Feld im Admin.

```ts
{
    id: '',
    enums: ['enum.rooms.wohnzimmer', 'enum.rooms.kueche'],
    list: {
        kind: 'battery', // 'battery' | 'number' | 'boolean'
        // roles: ['value.temperature'], // nur bei number / boolean, Pflicht
        // sort: 'desc',                 // nur bei number / boolean
        maxValue: 20,
        maxItems: 6,
        // pathFilter: 'alias.0.*',      // nur Datenpunkte mit passender ID
    },
},
```

- Die Raum-IDs (`enum.rooms.…`) stehen im Tab **Kategorien** bzw. im Tab **Objekte** unter `enum.rooms`.
- `icon`, `icon2`, `onColor`, `offColor` und `colorScale` gelten wie bei anderen Items, aber nur für `number` und `boolean`.
- Sortiert und gefiltert wird auf den Menüseiten (im Admin: **cardGrid**, **cardGrid2**, **cardGrid3**, **cardEntities** und **cardSchedule**).
- Bei `number` / `boolean` ohne Rolle meldet das Log `List item: no roles for a number list!` bzw. `… for a boolean list!`.

Beispiel **Akku-Übersicht ganzes Haus** — alle Räume, die sechs schwächsten Akkus unter 30 %:

```ts
{ id: '', list: { kind: 'battery', allRooms: true, maxValue: 30, maxItems: 6 } },
```

Ohne Raum, aber nur zigbee-Geräte: `{ id: '', list: { kind: 'battery', pathFilter: 'zigbee.0.*' } }`.

## Fallstricke

**Neue Geräte erscheinen erst nach einem Neustart.** Die Liste entsteht beim Start des Adapters. Wer einem Raum ein Gerät hinzufügt, startet den Adapter neu (oder speichert die Seitenkonfiguration).

**Mit Räumen muss der Raum das Gerät enthalten, nicht nur der Name passen.** Bei **-alle-** und einzelnen Räumen wird nur in den Mitgliedern der Räume gesucht (Tab *Kategorien*); ein Gerät ohne Raum fehlt dann. Wer auch Geräte ohne Raum will, lässt das Feld **Räume** leer.

**Leeres Raum-Feld = ganze Installation.** Ohne Raum und ohne Pfadfilter findet eine Liste mit allgemeinen Rollen sehr viele Datenpunkte. Rollen genau wählen oder den Pfadfilter setzen.

**Zwei passende Datenpunkte → zwei gleichnamige Items.** Jeder passende Datenpunkt wird ein Item mit dem Namen seines Geräts. Hat ein Gerät z. B. zwei Temperaturen, steht es zweimal da. Abhilfe: nur den gewünschten Datenpunkt statt des ganzen Geräts in den Raum legen, oder dem anderen Datenpunkt per Alias eine andere Rolle geben.

**Gerät und Alias im selben Raum → doppelt.** Steht ein Gerät und sein Alias im Raum, findet die Liste beide. Mit dem [Pfadfilter](#pfadfilter) `alias.0.*` bleibt nur der Alias.

**Ein ganzer Ordner oder eine Instanz im Raum → alle Items heißen gleich.** Liegt das Mitglied über den Geräten, nimmt die Liste den Namen des Mitglieds ([Abschnitt 6](#6-welcher-name-am-panel-steht)). Lieber die einzelnen Geräte in den Raum legen.

**Räume und Rollen lädt der Dialog vom laufenden Adapter.** Ist die Instanz aus, zeigt der Dialog „Der Adapter antwortet nicht – Räume und Rollen können nicht geladen werden. Instanz starten.“ und die Auswahl bleibt leer; schon gewählte Räume erscheinen dann mit ihrer ID statt mit dem Namen, gewählte Rollen bleiben erhalten.

**Batterie-Warnungen zählen als 5 und 100.** Eine Akku-Liste mit **Min 10** blendet deshalb alle Geräte mit „Batterie schwach“ aus — für „nur schwache Akkus“ **Max** setzen, nicht Min.

**Die Liste springt nicht, während du auf die Seite schaust.** Reihenfolge und Auswahl werden bei jedem Aufruf der Seite festgelegt — auch beim Zurückkehren nach einem Popup oder dem Bildschirmschoner. Dazwischen kommen keine Items dazu und fallen keine weg.
