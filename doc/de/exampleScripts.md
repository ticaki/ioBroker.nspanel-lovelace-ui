# Beispielskripte

Kleine Skripte für den **javascript-Adapter**, die Datenpunkte des Adapters verbinden. Jedes Skript in ein neues JavaScript-Skript kopieren (nicht TypeScript), die Konstanten oben anpassen und starten.

Inhalt:
- [Abfall-Termin als Infoicon neben der Uhr](#1-abfall-termin-als-infoicon-neben-der-uhr)
- [Adapter-Updates als Popup](#2-adapter-updates-als-popup)
- [Fallstricke](#fallstricke)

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

## Fallstricke

- **Ein eigenes Infoicon geht verloren.** Das Skript schreibt `infoIcon`, `infoColor` und `infoText` bei jeder Änderung der Termine und jede Nacht neu; was dort von Hand oder von einem anderen Skript steht, wird überschrieben.
- **Statt des Termins steht ein Timer-Symbol da.** Ein Timer auf dem Screensaver verdrängt das eigene Infoicon und seine Farbe, siehe [Tipp auf das Infoicon](screensaver#18-tipp-auf-das-infoicon).
- **Das Update-Popup kommt nicht.** Ist beim Senden kein Panel online, verwirft der Adapter die Nachricht; das Popup erscheint dann erst bei der nächsten Änderung der Update-Liste oder nach einem Neustart des Skripts.
