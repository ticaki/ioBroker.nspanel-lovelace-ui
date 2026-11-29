# Beispielskripte

Kleine Skripte für den **javascript-Adapter**, die Datenpunkte des Adapters verbinden. Jedes Skript in ein neues JavaScript-Skript kopieren (nicht TypeScript), die Konstanten oben anpassen und starten.

Inhalt:
- [Abfall-Termin als Infoicon neben der Uhr](#abfall-termin-als-infoicon-neben-der-uhr)

## Abfall-Termin als Infoicon neben der Uhr

Zeigt den nächsten Abfall-Termin als [Infoicon](screensaver) neben der Uhr des Screensavers: Icon und Farbe der Abfallart, ein Tipp auf das Icon zeigt alle Termine dieses Tages, z. B. „Morgen wird abgeholt: Biomüll, Papier“. Außerhalb der eingestellten Tage verschwindet das Icon.

Voraussetzung: Auf der [Abfall-Seite](cardTrash#termine-als-datenpunkte) ist **Termine als Datenpunkte** auf mindestens 1 gestellt.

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
- **SEITE** ist der Ordner der Abfall-Seite unter `nspanel-lovelace-ui.0.trash` (die Eindeutige ID der Seite; Leerzeichen und Sonderzeichen stehen dort als `_`).
- Läuft der Adapter als andere Instanz als `0`, an den drei Stellen `nspanel-lovelace-ui.0` anpassen.
