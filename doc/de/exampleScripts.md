# Beispielskripte

Kleine Skripte für den **javascript-Adapter**, die Datenpunkte des Adapters verbinden. Jedes Skript in ein neues JavaScript-Skript kopieren (nicht TypeScript), die Konstanten oben anpassen und starten.

Inhalt:
- [Abfall-Termin als Infoicon neben der Uhr](#1-abfall-termin-als-infoicon-neben-der-uhr)
- [Adapter-Updates als Popup](#2-adapter-updates-als-popup)
- [Dynamischer Indikator: Abfall-Termin auf dem Screensaver](#3-dynamischer-indikator-abfall-termin-auf-dem-screensaver)
- [Eingangsverzögerung mit Countdown an der Alarmseite](#4-eingangsverzögerung-mit-countdown-an-der-alarmseite)

## 1. Abfall-Termin als Infoicon neben der Uhr

Zeigt den nächsten Abfall-Termin als [Infoicon](screensaver#18-tipp-auf-das-infoicon) neben der Uhr des Screensavers: Icon und Farbe der Abfallart, ein Tipp auf das Icon zeigt alle Termine dieses Tages, z. B. „Morgen wird abgeholt: Biomüll, Papier“. Außerhalb der eingestellten Tage verschwindet das Icon.

Voraussetzung: Die [Abfall-Seite](cardTrash#12-termine-als-datenpunkte) hat den Importtyp *Import über .ics-Datei*, und dort ist **Termine als Datenpunkte** auf mindestens 1 gestellt. Das Skript kennt nur so viele Termine, wie dort eingestellt sind: Werden an einem Tag mehrere Abfallarten abgeholt, entsprechend mehr wählen. Der Tipp auf das Icon braucht die **TFT 6.2.0**.

Das Skript überschreibt `infoIcon`, `infoColor` und `infoText` des Panels.

```javascript
// Abfall-Termin als Infoicon neben der Uhr

const PANEL = 'A0B1C2D3E4F5'; // Ordnername unter nspanel-lovelace-ui.0.panels
const SEITE = 'Abfall'; // Ordnername unter nspanel-lovelace-ui.0.trash
const TAGE_VORHER = 1; // 0 = nur am Abholtag, 1 = ab dem Vortag, 2 = ab zwei Tage vorher …

const TERMINE = 'nspanel-lovelace-ui.0.trash.' + SEITE + '.';
const INFO = 'nspanel-lovelace-ui.0.panels.' + PANEL + '.cmd.screenSaver.';

// Tage von heute bis zum Termin: heute = 0, morgen = 1 …
function tageBis(zeit) {
    const heute = new Date();
    heute.setHours(0, 0, 0, 0);
    const tag = new Date(zeit);
    tag.setHours(0, 0, 0, 0);
    return Math.round((tag.getTime() - heute.getTime()) / 86400000);
}

function aktualisieren() {
    // die Termine 0 … 4 lesen, fehlende und leere überspringen
    const termine = [];
    for (let n = 0; n < 5; n++) {
        const id = TERMINE + n + '.';
        if (!existsState(id + 'date') || !getState(id + 'date').val) {
            continue;
        }
        termine.push({
            date: getState(id + 'date').val,
            color: getState(id + 'color').val,
            icon: getState(id + 'icon').val,
            text: getState(id + 'text').val,
        });
    }

    // kein Termin oder noch zu weit weg: Icon aus
    if (termine.length === 0 || tageBis(termine[0].date) > TAGE_VORHER) {
        setState(INFO + 'infoIcon', '');
        return;
    }

    // alle Termine am Tag des ersten Termins
    const erster = termine[0];
    const tage = tageBis(erster.date);
    const namen = termine.filter(t => tageBis(t.date) === tage).map(t => t.text);

    let wann = 'Am ' + formatDate(erster.date, 'DD.MM.');
    if (tage === 0) {
        wann = 'Heute';
    } else if (tage === 1) {
        wann = 'Morgen';
    }

    setState(INFO + 'infoColor', erster.color);
    setState(INFO + 'infoText', wann + ' wird abgeholt: ' + namen.join(', '));
    setState(INFO + 'infoIcon', erster.icon);
}

// bei jeder Änderung der Termine, jede Nacht um 00:01 und beim Skriptstart
on({ id: new RegExp('^nspanel-lovelace-ui\\.0\\.trash\\.' + SEITE + '\\.'), change: 'ne' }, async () => {
    await sleep(100); // kurz warten, bis alle gleichzeitig geänderten Datenpunkte da sind
    aktualisieren();
});
schedule('1 0 * * *', aktualisieren);
aktualisieren();
```

- **PANEL** ist der Ordner des Panels im Objektbaum unter `nspanel-lovelace-ui.0.panels`.
- **SEITE** ist der Ordner der Abfall-Seite unter `nspanel-lovelace-ui.0.trash` (die Eindeutige ID der Seite; Leerzeichen, Umlaute und Sonderzeichen stehen dort als `_`).
- **TAGE_VORHER** legt fest, wie viele Tage vor der Abholung das Icon erscheint; `0` zeigt es nur am Abholtag.
- Läuft der Adapter als andere Instanz als `0`, an den drei Stellen `nspanel-lovelace-ui.0` anpassen.

### Fallstricke

- **Ein eigenes Infoicon geht verloren.** Das Skript schreibt `infoIcon`, `infoColor` und `infoText` bei jeder Änderung der Termine und jede Nacht neu; was dort von Hand oder von einem anderen Skript steht, wird überschrieben.
- **Statt des Termins steht ein Timer-Symbol da.** Ein Timer auf dem Screensaver verdrängt das eigene Infoicon und seine Farbe, siehe [Tipp auf das Infoicon](screensaver#18-tipp-auf-das-infoicon).

## 2. Adapter-Updates als Popup

Zeigt die verfügbaren Adapter-Updates als [Popup](pagePopup) auf den Panels, je Adapter eine Zeile mit neuer und installierter Version, z. B. `javascript: 9.1.0 (9.0.6)`. Gibt es keine Updates mehr, nimmt das Skript das Popup wieder weg.

Voraussetzung: Der Admin-Adapter liefert unter `admin.0.info.updatesJson` die Liste der Updates (das tut er von sich aus). Das Skript schaut bei jeder Änderung dieses Datenpunkts und beim Skriptstart nach.

```javascript
// Adapter-Updates als Popup auf den Panels

const ID = 'AdapterUpdates'; // Name des Popups, damit das Skript es wieder entfernen kann

function aktualisieren(json) {
    // eine Zeile je Adapter: Name: neue Version (installierte Version)
    const zeilen = [];
    try {
        const updates = JSON.parse(json);
        for (const name of Object.keys(updates)) {
            zeilen.push(name + ': ' + updates[name].availableVersion + ' (' + updates[name].installedVersion + ')');
        }
    } catch {
        // kein gültiges JSON: so tun, als gäbe es keine Updates
    }

    if (zeilen.length > 0) {
        sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
            id: ID,
            headline: 'Adapterupdates verfügbar',
            text: zeilen.join('\n'),
            buttonRight: 'OK',
            alwaysOn: false,
        });
    } else {
        // keine Updates (mehr): Popup entfernen
        sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', { id: ID, priority: -1 });
    }
}

// bei jeder Änderung der Update-Liste und beim Skriptstart
on({ id: 'admin.0.info.updatesJson', change: 'ne' }, async obj => {
    await sleep(100); // kurz warten, wie in allen Beispielen
    aktualisieren(obj.state.val);
});
aktualisieren(getState('admin.0.info.updatesJson').val);
```

- **Ohne `panel`** geht das Popup an **alle** Panels und weckt das Display auch aus dem Bildschirmschoner. Soll es nur auf einem Panel erscheinen, in die Nachricht `panel: 'Küche'` aufnehmen – erlaubt sind Name, friendlyName oder Topic des Panels, für mehrere Panels ein Array wie `panel: ['Küche', 'Flur']`.
- **`priority: -1`** mit derselben `id` entfernt das Popup wieder. Eine neue Nachricht mit derselben `id` ersetzt das vorhandene Popup, es stapelt sich also nichts.
- **OK** rechts erledigt das Popup; geht es an mehrere Panels, verschwindet es damit auf allen. Was die Knöpfe sonst tun, steht unter [Die drei Knöpfe](pagePopup#4-die-drei-knöpfe-das-x-und-die-rückmeldungen).
- **`alwaysOn: false`** lässt das Popup nach dem Screensaver-Timeout des Panels von selbst schließen; damit ist es erledigt. Wer es stehen lassen will, bis jemand OK drückt, lässt die Zeile weg.
- Viele Zeilen passen nicht auf einmal aufs Panel; dann blättert das Panel den Text durch.
- Läuft der Admin oder dieser Adapter als andere Instanz als `0`, `admin.0` bzw. `nspanel-lovelace-ui.0` anpassen.

### Fallstricke

- **Das Update-Popup kommt nicht.** Ist beim Senden kein Panel online, verwirft der Adapter die Nachricht; das Popup erscheint dann erst bei der nächsten Änderung der Update-Liste oder nach einem Neustart des Skripts.

## 3. Dynamischer Indikator: Abfall-Termin auf dem Screensaver

Zeigt, wie man einen **dynamischen Indikator** baut: Symbol, Farbe und Sichtbarkeit eines [Indikators](screensaver#8-indikatoren-und-tasten) kommen aus eigenen Datenpunkten, und ein Skript schreibt sie. Der Anwendungsfall ist der nächste Abfall-Termin:

- Steht ein Termin an, erscheint auf dem Screensaver ein Indikator, der alle 3 Sekunden wechselt – zwischen dem **Symbol der Abfallart** und dem **Tag der Abholung** als Text (`heute`, `morgen` oder das Datum wie `10.12.`).
- Ein **Tipp** auf den Indikator öffnet ein Popup mit allen anstehenden Terminen, ein **langer Druck** öffnet die Abfall-Seite.
- Gibt es keinen Termin in den nächsten Tagen, verschwindet der Indikator; sein Platz bleibt leer, die anderen Indikatoren bleiben, wo sie sind.

| Symbol | Tag der Abholung | Popup nach dem Tipp |
|---|---|---|
| ![Screensaver Kacheln: oben der vierte Indikator mit einer blauen Mülltonne](../Pictures/exampleScripts/dynamic-indicator-icon.png) | ![Derselbe Screensaver drei Sekunden später: an Stelle der Mülltonne steht in Rot „morgen“](../Pictures/exampleScripts/dynamic-indicator-date.png) | ![Popup mit großer blauer Mülltonne, darunter „morgen: Papier“, rechts ein grüner Knopf mit Haken](../Pictures/exampleScripts/dynamic-indicator-popup.png) |

Voraussetzung:

- Die [Abfall-Seite](cardTrash#12-termine-als-datenpunkte) hat den Importtyp *Import über .ics-Datei*, und dort ist **Termine als Datenpunkte** auf mindestens 1 gestellt. Das Popup kennt nur so viele Termine, wie dort eingestellt sind.
- Der Screensaver hat die Version **Kacheln** (`screensaver5`). Sie braucht eine TFT mit dieser Seite, siehe [Voraussetzung: eine TFT mit der Seite screensaver5](screensaver#voraussetzung-eine-tft-mit-der-seite-screensaver5). Nur Kacheln kann den Text auf dem Indikator in einer kleineren Schrift zeigen (mehr dazu unten).
- Das große Symbol im Popup braucht die **TFT 6.2.0** (siehe [Großes Symbol](pagePopup#6-großes-symbol-ab-tft-620)); eine ältere TFT zeigt das Popup klassisch mit kleinem Symbol.

Das Skript legt seine vier Datenpunkte unter `0_userdata.0.NSPanel.Abfall` selbst an:

| Datenpunkt | Typ | Inhalt |
|---|---|---|
| `Icon` | string | Was der Indikator zeigt: ein Icon-Name wie `trash-can` oder ein Text wie `morgen¬1`. |
| `Farbe` | string | Farbe des Indikators als `#rrggbb`. |
| `Sichtbar` | boolean | `true`, solange ein Termin ansteht. |
| `Tipp` | boolean | Der Adapter schreibt hier `true`, wenn jemand auf den Indikator tippt. |

```javascript
// Dynamischer Indikator: Abfall-Termin auf dem Screensaver (Version Kacheln)

const SEITE = 'Abfall'; // Ordnername unter nspanel-lovelace-ui.0.trash
const TAGE_VORHER = 3; // so viele Tage vor der Abholung erscheint der Indikator
const ORDNER = '0_userdata.0.NSPanel.Abfall.'; // hier legt das Skript seine Datenpunkte an
const WECHSEL = 3000; // Symbol und Tag wechseln alle 3000 ms

const TERMINE = 'nspanel-lovelace-ui.0.trash.' + SEITE + '.';
const ROT = '#FF0000';

let termine = []; // die anstehenden Termine, der nächste zuerst
let zeigeTag = false; // false = Symbol, true = Tag der Abholung
let timer = null;

// Tage von heute bis zum Termin: heute = 0, morgen = 1 …
function tageBis(zeit) {
    const heute = new Date();
    heute.setHours(0, 0, 0, 0);
    const tag = new Date(zeit);
    tag.setHours(0, 0, 0, 0);
    return Math.round((tag.getTime() - heute.getTime()) / 86400000);
}

// „heute“, „morgen“ oder das Datum – „übermorgen“ wäre zu breit für die Kachel
function wann(zeit) {
    const tage = tageBis(zeit);
    if (tage === 0) {
        return 'heute';
    }
    if (tage === 1) {
        return 'morgen';
    }
    return formatDate(zeit, 'DD.MM.');
}

// die Termine 0 … 4 lesen: leere und vergangene überspringen, nur bis TAGE_VORHER
function termineLesen() {
    termine = [];
    for (let n = 0; n < 5; n++) {
        const id = TERMINE + n + '.';
        if (!existsState(id + 'date') || !getState(id + 'date').val) {
            continue;
        }
        const termin = {
            date: getState(id + 'date').val,
            color: getState(id + 'color').val,
            icon: getState(id + 'icon').val,
            text: getState(id + 'text').val,
        };
        if (tageBis(termin.date) < 0) {
            continue; // schon vorbei
        }
        if (tageBis(termin.date) > TAGE_VORHER) {
            break; // noch zu weit weg, die folgenden erst recht
        }
        termine.push(termin);
    }
}

// den nächsten Termin auf den Indikator schreiben: Symbol oder Tag
function zeigen() {
    const erster = termine[0];
    if (zeigeTag) {
        // ¬1 = Schrift 1 (32 px): nur so passt der Text auf die Kachel. Der Tag steht immer in Rot.
        setState(ORDNER + 'Icon', wann(erster.date) + '¬1', true);
        setState(ORDNER + 'Farbe', ROT, true);
    } else {
        // das Symbol in der Farbe der Abfallart, wenn heute oder morgen abgeholt wird, sonst in Rot
        setState(ORDNER + 'Icon', erster.icon, true);
        setState(ORDNER + 'Farbe', tageBis(erster.date) <= 1 ? erster.color : ROT, true);
    }
}

// Symbol und Tag abwechseln
function wechseln() {
    zeigeTag = !zeigeTag;
    zeigen();
}

function aktualisieren() {
    termineLesen();
    clearInterval(timer);
    timer = null;
    zeigeTag = false;

    // kein Termin: Indikator ausblenden, nichts wechselt
    if (termine.length === 0) {
        setState(ORDNER + 'Sichtbar', false, true);
        return;
    }

    zeigen();
    setState(ORDNER + 'Sichtbar', true, true);
    timer = setInterval(wechseln, WECHSEL);
}

// Tipp auf den Indikator: Popup mit allen anstehenden Terminen
on({ id: ORDNER + 'Tipp', val: true, change: 'any' }, async () => {
    await sleep(100); // kurz warten, wie in allen Beispielen
    if (termine.length === 0) {
        return; // kein Termin, nichts zu zeigen
    }
    const erster = termine[0];
    sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
        id: 'Abfalltermine',
        global: true,
        headline: 'Abfalltermine',
        text: termine.map(t => wann(t.date) + ': ' + t.text).join('\n'),
        icon: erster.icon,
        iconColor: erster.color,
        largeIcon: termine.length === 1, // ein Termin: großes Symbol, mehrere: Liste
        textSize: 2,
        buttonRight: 'OK',
    });
});

// bei jeder Änderung der Termine und jede Nacht um 00:01 (aus „morgen“ wird „heute“)
on({ id: new RegExp('^nspanel-lovelace-ui\\.0\\.trash\\.' + SEITE + '\\.'), change: 'ne' }, async () => {
    await sleep(100); // kurz warten, bis alle gleichzeitig geänderten Datenpunkte da sind
    aktualisieren();
});
schedule('1 0 * * *', aktualisieren);

// beim Skriptstart: eigene Datenpunkte anlegen (falls es sie noch nicht gibt), dann loslegen
async function start() {
    await createStateAsync(ORDNER + 'Icon', '', { name: 'Abfall-Indikator: Icon oder Text', type: 'string', role: 'text', read: true, write: true });
    await createStateAsync(ORDNER + 'Farbe', '', { name: 'Abfall-Indikator: Farbe', type: 'string', role: 'level.color.rgb', read: true, write: true });
    await createStateAsync(ORDNER + 'Sichtbar', false, { name: 'Abfall-Indikator: sichtbar', type: 'boolean', role: 'indicator', read: true, write: true });
    await createStateAsync(ORDNER + 'Tipp', false, { name: 'Abfall-Indikator: Tipp', type: 'boolean', role: 'button', read: true, write: true });
    aktualisieren();
}
start();
```

- **SEITE** ist der Ordner der Abfall-Seite unter `nspanel-lovelace-ui.0.trash` (die Eindeutige ID der Seite; Leerzeichen, Umlaute und Sonderzeichen stehen dort als `_`).
- **TAGE_VORHER** legt fest, wie viele Tage vor der Abholung der Indikator erscheint; `0` zeigt ihn nur am Abholtag.
- **ORDNER** ist der Ort der vier Datenpunkte. Das Skript legt sie beim ersten Start an; die IDs braucht man gleich im Admin. `createStateAsync` nimmt die volle ID mit `0_userdata.0.` – ohne diesen Anfang landen die Datenpunkte unter `javascript.0`.
- **WECHSEL** ist die Zeit in Millisekunden, nach der Symbol und Tag wechseln. Der Wechsel läuft, solange ein Termin ansteht, und hört auf, sobald keiner mehr da ist.
- **Die Farben:** Das Symbol hat die Farbe der Abfallart, solange heute oder morgen abgeholt wird – dann ist die Tonne gemeint, die jetzt raus muss. Liegt der Termin weiter weg, steht das Symbol in Rot; der Tag der Abholung steht immer in Rot.
- **Das Popup** geht ohne `panel` an **alle** Panels, `global: true` lässt es mit **OK** auf allen verschwinden. Soll es nur auf dem Panel erscheinen, auf dem getippt wurde, `panel: 'Küche'` aufnehmen (wie in [Kapitel 2](#2-adapter-updates-als-popup)). Bei genau einem Termin zeigt es das große Symbol der Abfallart und eine Zeile wie `morgen: Papier`, bei mehreren eine Liste mit kleinem Symbol. Als großes Symbol kennt das Panel nur eine feste Liste – `trash-can` und `calendar` gehören dazu, `trash-can-outline` erst ab der TFT 6.3.0 –, jedes andere Icon erscheint dort als `information-outline` (siehe [Großes Symbol](pagePopup#6-großes-symbol-ab-tft-620)).
- Läuft der Adapter als andere Instanz als `0`, an den drei Stellen `nspanel-lovelace-ui.0` anpassen.

### Die Schrift des Tages

Der Datenpunkt `Icon` darf einen Icon-Namen oder beliebigen Text enthalten. Ein Text erscheint in der Schrift, in der der Indikator sonst sein Symbol zeichnet – auf den Kacheln ist das die **Schrift 4 (80 px fett)**. Darin ist schon **„morgen“ zu lang**: Es bräuchte 230 Pixel, eine Kachel ist etwa 90 Pixel breit.

Darum hängt das Skript an den Text `¬1` an. Endet der Wert auf `¬` und eine Schrift-ID, nimmt der Indikator diese Schrift – das gilt vor der Einstellung **Icon-Schrift** des Items und vor den Vorgaben. Die Schriften:

| ID | Größe | Symbole | Zeichen |
|---|---|---|---|
| `0` | 24 px | nein | viele, auch Griechisch und Kyrillisch |
| `1` | 32 px | **ja** | Latin-1 mit Umlauten (kein `€`) |
| `2` | 32 px | nein | wie `0` |
| `3` | 48 px | **ja** | wie `1` |
| `4` | 80 px fett | **ja** | wie `1` |
| `5` | 128 px fett | nein | nur ASCII |

Für einen kurzen Text auf dem Indikator ist **Schrift 1** die richtige: In ihr ist „heute“ 62 Pixel breit, „morgen“ 87 und `10.12.` 64 – das passt. „übermorgen“ hätte selbst hier 138 Pixel und passt nicht mehr, deshalb zeigt das Skript ab dem dritten Tag das Datum. Ein Symbol in den Schriften 0, 2 oder 5 kann das Panel nicht zeichnen; dort lässt der Adapter den Zusatz weg, und das Symbol steht in der normalen Schrift.

Den Zusatz wertet nur der Screensaver **Kacheln** in seinen Indikatoren aus. In den anderen Versionen entfernt ihn der Adapter wieder, und der Text erscheint in der normalen Schrift des Indikators.

### Einrichten im Admin

Erst das Skript einmal starten, damit es die Datenpunkte anlegt. Dann im Tab **Screensaver** den Eintrag mit der Version **Kacheln** öffnen und im Bereich **Indikatoren** auf den Platz klicken, auf dem der Abfall-Indikator stehen soll – im Bild Platz 4. Im Item-Dialog (siehe [Items: der Item-Dialog](screensaver#4-items-der-item-dialog)):

1. **Quelle** *Datenpunkt*, **Datenpunkt** `0_userdata.0.NSPanel.Abfall.Sichtbar`.
2. **Symbol (an / Wert):** In der Icon-Auswahl den Eintrag **Benutzerdefinierter Datenpunkt…** wählen; es öffnet sich die Objektauswahl, dort `0_userdata.0.NSPanel.Abfall.Icon` aussuchen. Das Feld zeigt danach die ID mit einem Datenpunkt-Symbol davor (Hinweis beim Darüberfahren: *Datenpunkt: sein Wert (Icon-Name oder Text) wird angezeigt*); der Knopf rechts im Feld (**Datenpunkt auswählen**) öffnet die Auswahl erneut. Ändert sich der Wert, zeichnet der Screensaver neu. **Symbol aus (false / 0)** und **Icon-Schrift** bleiben leer.
3. **Farbe aus Datenpunkt**, **Datenpunkt mit der Farbe** `0_userdata.0.NSPanel.Abfall.Farbe` (siehe [Farbe](screensaver#farbe)).
4. **Aktion beim Drücken** **Taste (schreibt true)**, **Datenpunkt, der beim Drücken geschrieben wird** `0_userdata.0.NSPanel.Abfall.Tipp`. Das löst das Popup aus.
5. **Aktion bei langem Drücken** **Seite öffnen** und die Abfall-Seite wählen (siehe [Aktion bei langem Drücken](screensaver#aktion-bei-langem-drücken)). Dafür braucht es kein Skript.
6. Unter **Sichtbarkeit** (siehe [Sichtbarkeit](screensaver#sichtbarkeit)): **Datenpunkt, der das Item bei false ausblendet** `0_userdata.0.NSPanel.Abfall.Sichtbar` und das Häkchen **Platz festpinnen** setzen. Damit steht der Indikator immer auf seinem Platz; ohne Termin bleibt der Platz leer, statt dass die übrigen Indikatoren nachrücken.
7. **Übernehmen** und die Konfiguration speichern.

Statt `true`/`false` kann der Sichtbarkeits-Datenpunkt auch eine Zahl enthalten, die den Platz bestimmt – siehe [Eine Zahl im Datenpunkt ist ein Platz](screensaver#eine-zahl-im-datenpunkt-ist-ein-platz). Für dieses Beispiel reicht `true`/`false` mit festgepinntem Platz.

### Fallstricke

- **Der Tag passt nicht auf den Indikator.** Der Zusatz `¬1` wirkt nur im Screensaver **Kacheln**, siehe [Die Schrift des Tages](#die-schrift-des-tages).

## 4. Eingangsverzögerung mit Countdown an der Alarmseite

Die [Alarmseite](cardAlarm) selbst kennt **keine Eingangs- und keine Ausgangsverzögerung**: Geht bei scharfer Anlage die Eingangstür auf, passiert am Panel nichts. Dieses Skript rüstet beides nach — mit einem Popup, das sekündlich herunterzählt, und dem Alarm, wenn bis dahin niemand die PIN eingegeben hat.

So läuft es ab:

1. Die Anlage wird scharf geschaltet (`.status` = `1`). Die Ausgangszeit beginnt: Solange sie läuft, zählt das Öffnen der Tür nicht. Ist die Tür danach noch offen, startet der Countdown.
2. Geht bei scharfer Anlage die Tür auf, öffnet das Skript die Alarmseite (`cmd.goToNavigationPoint`) — auch aus dem Bildschirmschoner heraus — und legt ein Popup darüber: „Alarm in 60 s“, jede Sekunde eine Zahl weniger.
3. Der Knopf **PIN** im Popup schließt es; darunter liegt die Alarmseite mit dem Ziffernblock. Der Countdown läuft unsichtbar weiter.
4. PIN eintippen und **Deaktivieren** drücken: `.status` wird `0`, das Skript bricht innerhalb einer Sekunde ab.
5. Ist die Zeit um und die Anlage noch scharf, setzt das Skript `.status` auf `4` — die Karte zeigt „Ausgel.“ mit roter Glocke und blinkt.

**Skript anlegen:** Den javascript-Adapter installieren (falls noch nicht geschehen), im Admin links **Skripte** öffnen und ein neues Skript vom Typ **JavaScript** anlegen. Den Text unten hineinkopieren, die Werte oben anpassen, speichern und mit ▶ starten. Fehler zeigt das Log unter dem Editor.

```javascript
// Eingangs- und Ausgangsverzögerung mit Countdown für eine Alarmseite (cardAlarm)

const PANEL = 'A0_B7_65_12_34_56'; // Ordnername des Panels unter nspanel-lovelace-ui.0.panels
const ALARMSEITE = 'alarmanlage'; // eindeutiger Name der Alarmseite
const STATUS = 'nspanel-lovelace-ui.0.panels.A0_B7_65_12_34_56.alarm.alarmanlage.status'; // vollständige ID aus der Objektansicht kopieren
const TUERKONTAKT = '0_userdata.0.Eingangstuer'; // Datenpunkt des Türkontakts
const TUER_OFFEN = true; // Wert, den der Türkontakt bei offener Tür meldet
const VERZOEGERUNG = 60; // Sekunden bis zum Alarm (Eingangsverzögerung)
const AUSGANG = 30; // Sekunden nach dem Scharfschalten, in denen das Öffnen der Tür nicht zählt

const KNOPF = 'nspanel-lovelace-ui.0.panels.' + PANEL + '.pagePopup.buttonMid'; // hier landet die Popup-ID, wenn der Knopf „PIN“ gedrückt wird
const POPUP_ID = 'eingangsverzoegerung';

let laeuft = false;
let ausgangTimer = null;

// der Countdown bis zum Alarm
async function countdown() {
    // nur wenn die Anlage scharf ist (1) und noch kein Countdown läuft
    if (laeuft || getState(STATUS).val !== 1) {
        return;
    }
    laeuft = true;
    setState(KNOPF, '', true); // true = nur Anzeige zurücksetzen, der Adapter reagiert nicht darauf

    // erst die Alarmseite öffnen – sie liegt dann unter dem Popup
    setState('nspanel-lovelace-ui.0.panels.' + PANEL + '.cmd.goToNavigationPoint', ALARMSEITE);
    await sleep(1000); // dem Panel Zeit für den Seitenwechsel lassen

    // läuft, solange die Anlage scharf ist (1) oder Deaktivieren auf die Genehmigung wartet (3)
    let rest = VERZOEGERUNG;
    while (getState(STATUS).val === 1 || getState(STATUS).val === 3) {
        if (rest === 0 && getState(STATUS).val === 1) {
            setState(STATUS, 4); // Zeit um und noch scharf: Alarm – ohne true, damit die Alarmseite darauf reagiert
            break;
        }
        // nach „PIN“ kein Popup mehr senden, sonst verdeckt es wieder den Ziffernblock
        if (rest > 0 && getState(KNOPF).val !== POPUP_ID) {
            sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', {
                id: POPUP_ID,
                panel: PANEL,
                priority: 1,
                headline: 'Alarmanlage',
                colorHeadline: '#ff0000',
                text: 'Alarm in ' + rest + ' s\nBitte PIN eingeben',
                textSize: 3,
                buttonMid: 'PIN',
                colorButtonMid: '#00ff00',
            });
        }
        if (rest > 0) {
            rest--;
        }
        await sleep(1000); // eine Sekunde warten
    }

    // priority -1 entfernt das Popup mit dieser ID
    sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', { id: POPUP_ID, panel: PANEL, priority: -1 });
    setState(KNOPF, '', true);
    laeuft = false;
}

// Scharfschalten startet die Ausgangszeit, jede andere Änderung beendet sie
on({ id: STATUS, change: 'ne' }, obj => {
    if (obj.state.val === 3 || obj.oldState.val === 3) {
        return; // Deaktivieren wartet auf Genehmigung oder wurde abgelehnt: Ausgangszeit nicht anfassen
    }
    clearTimeout(ausgangTimer);
    ausgangTimer = null;
    if (obj.state.val !== 1) {
        return;
    }
    ausgangTimer = setTimeout(() => {
        ausgangTimer = null;
        // Tür nach der Ausgangszeit noch offen: Countdown starten
        if (getState(TUERKONTAKT).val === TUER_OFFEN) {
            countdown();
        }
    }, AUSGANG * 1000);
});

// Tür geht auf
on({ id: TUERKONTAKT, val: TUER_OFFEN, change: 'ne' }, async () => {
    await sleep(100); // kurz warten, bis alle gleichzeitig geänderten Datenpunkte da sind
    if (ausgangTimer) {
        return; // Ausgangszeit läuft noch
    }
    await countdown();
});

// Skript gestoppt: Popup entfernen
onStop(() => sendTo('nspanel-lovelace-ui.0', 'setPopupNotification', { id: POPUP_ID, panel: PANEL, priority: -1 }));
```

Oben im Skript stehen die Einstellungen:

| Konstante | Bedeutung |
|---|---|
| `PANEL` | Der Ordnername des Panels unter `nspanel-lovelace-ui.0.panels`. In der Objektansicht steht dort bei einem Hardware-Panel die MAC-Adresse mit Unterstrichen (z. B. `A0_B7_65_12_34_56`), der Panelname aus dem Admin in der Spalte *Name*. |
| `ALARMSEITE` | Der eindeutige Name der Alarmseite (siehe [Seite anlegen](cardAlarm#1-seite-anlegen)) — so, wie er im Admin steht. |
| `STATUS` | Die **vollständige ID** des Datenpunkts `.status` dieser Alarmseite, aus der Objektansicht kopiert. Abtippen lohnt nicht: Leerzeichen und Umlaute im Seitennamen werden in der ID zu `_`, und mit *Status für alle Panels gemeinsam* liegt der Datenpunkt unter `nspanel-lovelace-ui.0.alarm.<Seite>` (siehe [Ein Zustand für mehrere Panels](cardAlarm#7-ein-zustand-für-mehrere-panels)). |
| `TUERKONTAKT` | Der Datenpunkt des Türkontakts. |
| `TUER_OFFEN` | Der Wert, den der Türkontakt bei offener Tür meldet. Nicht jeder Kontakt meldet `true`/`false`: In der Objektansicht die Tür öffnen, nachsehen, welcher Wert kommt, und genau den hier eintragen. |
| `VERZOEGERUNG` | Die Eingangsverzögerung: Sekunden vom Öffnen der Tür bis zum Alarm. |
| `AUSGANG` | Die Ausgangszeit: Sekunden nach dem Scharfschalten, in denen das Öffnen der Tür nicht zählt. |

Was man dazu wissen sollte:

- **Die Ausgangszeit gibt es nur im Skript.** Die Karte zeigt nach dem Scharfschalten sofort ganz normal „scharf“; sie geht dafür nicht über `arming`. Nur das Skript wartet `AUSGANG` Sekunden, bevor es auf die Tür achtet. Ist die Tür danach noch offen, startet der Countdown — auch, wenn sie schon beim Scharfschalten offen war.
- **Funktioniert auch mit *Genehmigt*.** Das Skript schreibt `.approve` nie. Die Ausgangszeit beginnt, wenn nach der Genehmigung `1` kommt. Wartet Deaktivieren auf die Genehmigung (`3`), läuft der Countdown weiter; ist die Zeit dann um, entscheidet die Genehmigung: `0` beendet ihn, `1` löst den Alarm aus (siehe [Genehmigt](cardAlarm#6-genehmigt-bestätigung-von-außen)).
- **„Ausgelöst“ ist nur die Anzeige am Panel.** Sirene, Licht oder eine Nachricht aufs Handy kommen über ein eigenes `on({ id: STATUS, val: 4 }, …)`.
- **Nur dieses eine Panel.** Popup und Seitenwechsel kommen nur an dem Panel aus `PANEL`.
- **Der Countdown baut nichts neu auf.** Das Skript schickt jede Sekunde dieselbe Meldung (gleiche `id`) mit neuem Text; der Adapter ersetzt sie an Ort und Stelle und schickt dem Panel nur den neuen Inhalt. Details zum Popup stehen unter [Popups](pagePopup).
- **Warum der mittlere Knopf:** Er schließt das Popup und führt immer zurück auf die Seite darunter, auch wenn noch andere Meldungen warten. Dabei schreibt der Adapter die `id` der Meldung nach `panels.<Panel>.pagePopup.buttonMid` (siehe [Popups – Knöpfe und Rückmeldungen](pagePopup#4-die-drei-knöpfe-das-x-und-die-rückmeldungen)). Daran erkennt das Skript, dass jemand die PIN eingeben will, und schickt das Popup nicht mehr — sonst läge es nach einer Sekunde wieder über dem Ziffernblock.
- **Das X hilft hier nicht.** Es schließt das Popup zwar, schreibt aber keinen Datenpunkt. Das Skript bemerkt es also nicht, und mit der nächsten Sekunde ist das Popup wieder da. Zum Eingeben der PIN ist der Knopf **PIN** da.
- **Deaktivieren auf anderem Weg** — per Visualisierung, App oder Skript über `.status` — beendet den Countdown ebenso; ein noch sichtbares Popup verschwindet, das Panel zeigt wieder die Alarmseite.
- **Nach dem Alarm** bleibt die Karte in `triggered`. Zurück geht es nur über einen neuen Wert in `.status` (siehe [Zustände](cardAlarm#5-zustände-und-was-die-karte-zeigt)).
- **Am Panel per PIN entschärfen:** Statt `setState(STATUS, 4)` kann das Skript auch `5` schreiben (`triggeredDisarmable`). Die Karte zeigt dann ebenfalls „ausgelöst“, bietet aber die Deaktivieren-Knöpfe — PIN plus Knopf entschärft wie im Zustand „scharf“, Fehlversuche bremst die PIN-Sperre. Ein eigenes `on({ id: STATUS, val: 4 }, …)` für Sirene & Co. muss dann auf `5` hören.
- **`pending` taugt nicht als Countdown-Zustand.** In `pending` sperrt die Karte die Tastatur, die PIN ließe sich nicht eingeben. Das Skript lässt die Karte deshalb in `armed`.
- **Die Alarmseite nicht verstecken.** Eine Seite mit *Versteckt* öffnet `cmd.goToNavigationPoint` nicht, solange am Panel *Seiten verbergen* an ist — das Panel meldet dann „Seite gesperrt“ (siehe [Seitendetails](PageConfig#seitendetails)).
- Das Popup weckt das Display auch aus dem Standby. Damit die Alarmseite während der PIN-Eingabe nicht in den Bildschirmschoner wechselt, hilft *Niemals aktivieren* unter **Verhalten des Screensavers** (siehe [Panel-Zuweisung und Navigation](cardAlarm#10-panel-zuweisung-und-navigation)).
