# Energie-Seite – Konfiguration im Admin

Die Energie-Seite zeigt ein Haus in der Mitte und bis zu **sechs Energieflüsse** darum herum — Photovoltaik, Netzbezug, Batterie, Wärmepumpe, Wallbox. Zu jedem Fluss gehören ein Symbol, ein Wert und eine **Animation**, deren Geschwindigkeit sich nach der Leistung richtet. Die Mitte ist der virtuelle Verteilerkasten: dort laufen alle Flüsse zusammen, über und unter dem Haussymbol steht je ein eigener Wert.

Angelegt wird sie im Tab **Seitenkonfiguration**, Seitentyp **Leistung**. Es sind mehrere Energie-Seiten möglich, und auf welchem Panel eine Seite erscheint, legt die Navigationszuweisung im selben Tab fest — ein Konfigurationsskript ist dafür nicht nötig. Seiten, die aus der früheren Tabelle *Page Power* oder aus einem Skript stammen, kommen nur über die [Migration](Migration) in diesen Tab.

Inhalt:
- [Seite anlegen](#1-seite-anlegen)
- [Das Raster: sechs Flächen um das Haus](#2-das-raster-sechs-flächen-um-das-haus)
- [Einen Fluss einrichten](#3-einen-fluss-einrichten)
- [Farbe nach Wert: die Farbskala](#4-farbe-nach-wert-die-farbskala)
- [Geschwindigkeit und Flussrichtung](#5-geschwindigkeit-und-flussrichtung)
- [Die beiden Hauswerte](#6-die-beiden-hauswerte)
- [Die interne Summe](#7-die-interne-summe)
- [Was auf dem Panel ankommt](#8-was-auf-dem-panel-ankommt)
- [Panel-Zuweisung und Navigation](#9-panel-zuweisung-und-navigation)
- [Fallstricke](#fallstricke)

## 1. Seite anlegen

1. Instanz-Einstellungen öffnen → Tab **Seitenkonfiguration**.
2. Links als Seitentyp **Leistung** wählen, einen Namen eintragen, **+** drücken.
3. Die Seite erscheint in der Liste, rechts öffnet sich der Editor.

**Eindeutige ID** über dem Raster ist der Seitenname; das Feld ist nur lesbar, der Name ist nach dem Anlegen fest. **Überschrift** ist die Kopfzeile am Panel — beim Anlegen wird der Seitenname eingetragen, ein leeres Feld zeigt am Panel wieder den Seitennamen.

> Wie bei allen Kartentypen sind die Felder der Hauptmaske gesperrt, solange die Instanz nicht läuft — ohne erklärenden Hinweis. Für die drei Dialoge dieser Seite gilt das nur teilweise, siehe [Abschnitt 3](#3-einen-fluss-einrichten).

> Stammt die Seite aus der alten Tabelle *Page Power* und hat im Admin noch keine Navigation, steht über dem Raster ein gelber Kasten: *Aus der alten Tabelle „Page Power" übernommen: Diese Seite bekommt ihre Navigation noch aus dem Skript (Seite „…"). Das ist veraltet – bitte hier eine Navigation zuweisen und die Seite aus dem Skript entfernen.* Was dahinter steckt, steht unter [Migration](Migration).

## 2. Das Raster: sechs Flächen um das Haus

<img alt="Das Raster: sechs Flächen um das Haus" src="../Pictures/pagePower/poweradmin-01-raster.png" width="100%"/>

Der Editor bildet die Karte als **Raster von drei mal drei** ab: links drei Flächen, rechts drei Flächen, in der Mitte oben **Haus oben**, in der Mitte das Haussymbol und darunter **Haus unten**.

| Bedienung | Wirkung |
|---|---|
| **Klick auf eine der sechs Flächen** | öffnet den Dialog *Leistungs-Slot bearbeiten: Leistung `n`*. |
| **Klick auf Haus oben / Haus unten** | öffnet *Haus oben bearbeiten* bzw. *Haus unten bearbeiten*. |
| **Ziehen einer Fläche auf eine andere** | **tauscht** die beiden Inhalte. So lassen sich die Flüsse umordnen, ohne sie neu einzutragen. |
| **Papierkorb-Symbol** | leert die Fläche. Der Knopf ist grau, solange die Fläche leer ist. |

Eine leere Fläche zeigt *(leer - zum Konfigurieren klicken)*, eine belegte den Anzeigenamen und darunter die ID des Datenpunkts. **Es sind immer genau sechs Flächen** — nicht mehr, nicht weniger. Nicht belegte bleiben leer.

> Das Ziehen funktioniert nur mit einem Zeigegerät und nur, wenn die Instanz läuft; getauscht werden ausschließlich die sechs Flächen, nicht die beiden Hausfelder.

> **Das Haussymbol selbst ist nicht einstellbar.** Der Adapter setzt dort immer das Symbol `home` in Weiß. Ein Name neben dem Haus ist nicht möglich: Das Feld dafür existiert im Datenmodell, wird aber nie gefüllt, und die Oberfläche bietet es gar nicht erst an.

## 3. Einen Fluss einrichten

<img alt="Dialog eines Leistungs-Slots" src="../Pictures/pagePower/poweradmin-02-slot.png" width="100%"/>

Im Dialog *Leistungs-Slot bearbeiten*:

| Feld | Wirkung |
|---|---|
| **Fluss: Linie mit Animation** / **Nur Icon und Wert** | Die Darstellung der Fläche. *Fluss* ist das bisherige Bild: Symbol, Name, Wert und die Linie mit dem laufenden Punkt. *Nur Icon und Wert* zeigt Symbol und Wert allein — für Zahlen, die keine Leistung sind, etwa die Tagesenergie in kWh oder den Ladestand in %. Ohne Linie, ohne Punkt, ohne Name; der Abschnitt *Geschwindigkeitsskala* entfällt, und die Fläche zählt **nie** in die [interne Summe](#7-die-interne-summe). Beim Umschalten auf *Nur Icon und Wert* geht der Haken *Einheit automatisch anpassen* aus. |
| **Anzeigename** | Die Beschriftung über der Flussanzeige, zum Beispiel der Name des Verbrauchers. Bleibt sie leer, steht am Panel **kein** Text; die Fläche im Editor zeigt dann ersatzweise „Leistung" mit ihrer Nummer. |
| **Icon** | Das Symbol des Flusses, aus der Symbolliste. Die Suche schlägt Varianten vor. |
| **Icon bei negativem Wert** | Ein zweites Symbol, das erscheint, sobald der Messwert negativ ist — etwa *Batterie lädt* gegen *Batterie entlädt*. Leer = dasselbe Symbol. |
| **Datenpunkt für Leistung** | Der Messwert. Die Auswahl zeigt nur Datenpunkte vom Typ Zahl. **Ohne ihn bleibt die Fläche am Panel leer** — gewarnt wird nicht. |
| **Nachkommastellen** | 0, 1 oder 2. |
| **Einheit** | Mit *Einheit automatisch anpassen*: die Einheit, in der der Wert **im Datenpunkt** steht — W, kW oder MW, der Adapter rechnet selbst auf die passende Stufe hoch oder herunter. Ohne den Haken: ein freies Textfeld, dessen Inhalt unverändert an den Wert gehängt wird (`kWh`, `%`, `m³`). |
| **Einheit automatisch anpassen** | Die automatische Stufe W → kW → MW mit höchstens sechs Zeichen (siehe [Abschnitt 8](#8-was-auf-dem-panel-ankommt)). Aus = der Adapter formatiert den Rohwert mit den Nachkommastellen und der eingetippten Einheit, wie bei den Hauswerten. **Für jede Einheit, die keine Leistung ist, muss der Haken aus sein**: Die Automatik liest das erste Zeichen der Einheit als SI-Vorsatz — `kWh` geht zufällig gut, aus `500 Pa` würde `500000 Ta`, aus `90 min` `0 in`. |
| **Farbeinstellungen** | Öffnet den Farbdialog der Seitenelemente: Farbe für positive und negative Werte und die Farbskala, siehe [Abschnitt 4](#4-farbe-nach-wert-die-farbskala). Darunter steht, was gerade gilt. |

Derselbe Datenpunkt versorgt **Wert, Farbe und Animation** zugleich.

<img alt="Energie-Seite mit vier Flusskacheln und zwei Kacheln im Modus Nur Icon und Wert: links unten der Netzbezug in Prozent, rechts unten die Tagesenergie des Hauses in kWh — ohne Linie, Punkt und Name, der Wert auf der Höhe des Symbols (Web-Panel)" src="../Pictures/pagePower/pagePower-wertkacheln.png" width="100%"/>

> ⚠️ **Die Einheit ist eine Angabe über den Datenpunkt, keine Zieleinheit.** Der Adapter liest sie als Einheit des Rohwerts und rechnet in die Basiseinheit um: Bei **kW** multipliziert er den Wert mit 1000, bei **MW** mit einer Million. Für einen Datenpunkt, der Watt liefert, steht hier also **W** — mit **kW** zeigt das Panel Werte um den Faktor 1000 zu hoch.

> **Die im Dialog gewählte Einheit gilt.** Eine Einheit am Datenpunkt (`common.unit`) wird im Betrieb nicht gelesen. Sie kommt genau einmal zum Tragen, nämlich bei der Übernahme aus der alten Tabelle (siehe [Migration](Migration)) — danach steht sie als Wert im Feld. Stammt die Seite von dort und trägt eine andere Einheit als W, kW oder MW (etwa kWh), ergänzt die Auswahlliste diese Einheit als vierten Eintrag. Wird sie einmal abgewählt, ist sie aus der Liste verschwunden.

> **Erzeugung und Verbrauch werden nicht eingestellt**, sie ergeben sich aus dem **Vorzeichen** des Messwerts und dem Haken *Flussrichtung umkehren*. Die Konvention lautet: Erzeuger fließen **zum Haus hin**, Verbraucher **davon weg**. In der Oberfläche steht dieser Satz nirgends — er ist aber der Schlüssel zu einer stimmigen Darstellung.

> Die drei Dialoge dieser Seite haben nur **schließen**, kein Abbrechen: Jede Eingabe wirkt sofort auf die Seite. Und anders als die Hauptmaske bleiben die Felder **auch bei gestoppter Instanz** bedienbar — mit Ausnahme von *Datenpunkt für Leistung* und *Icon*, die beide eine laufende Instanz brauchen.

## 4. Farbe nach Wert: die Farbskala

<img alt="Farbskala: die Felder erscheinen erst mit dem Haken" src="../Pictures/pagePower/poweradmin-03-farbskala.png" width="100%"/>

Der Knopf **Farbeinstellungen** öffnet denselben Farbdialog, den auch die Seitenelemente der anderen Karten benutzen — mit allen Möglichkeiten eines Seitenelements. Darunter zeigt der Slot-Dialog, was gerade gilt: die beiden Farben und, wenn eingeschaltet, die Skala mit Modus und Grenzen.

| Feld | Wirkung |
|---|---|
| **Farbe Max** | Die Farbe des Symbols bei **positivem** Messwert — und mit Skala die Farbe am **oberen** Ende. |
| **Farbe Min** | Die Farbe bei **negativem** Messwert — und mit Skala die Farbe am **unteren** Ende. Leer = wie *Farbe Max*. |
| **Farbeinstellungen aktivieren** | Schaltet die Farbskala ein. Ohne Skala gelten nur die beiden festen Farben; der Umschaltpunkt ist die Null. |
| **Min-Wert** / **Max-Wert** | Die Ränder der Skala, im Rohwert des Datenpunkts. |
| **Bester Wert** | Der Wert, der als „gut" gilt. Leer = kein Bestwert. |
| **Farbe Best** | Eine eigene Farbe für den besten Wert (nur in den Modi *Gemischt*, *Farbton* und *CIE*). |
| **Farbmodus** | *Gemischt* (RGB), *Farbton* (HSV) und *CIE* laufen von *Farbe Min* nach *Farbe Max*. *Tri-Gradient* ist der feste Verlauf Rot–Gelb–Grün, *Quad-Gradient* Rot–Gelb–Grün–Blau — beide ignorieren die eigenen Farben; die *verankerten* Varianten legen Gelb bzw. Grün auf den besten Wert. |
| **Logarithmische Skalierung** | Linear, oder log10 zum Min- bzw. Max-Ende — für Werte mit großer Spanne. |

Seiten, die vor dieser Version angelegt wurden, zeigen ihre bisherige Skala im Dialog als *Tri-Gradient* mit den drei bekannten Grenzen. Am Panel ändert sich nichts, bis man etwas umstellt.

Die drei üblichen Einstellungen im Modus *Tri-Gradient* (Grün auf dem besten Wert, Rot an beiden Rändern):

- **Beispiel 1 — 0 W grün, 100 W rot:** Min-Wert `0`, Max-Wert `100`, bester Wert `0`.
- **Beispiel 2 — 0 W rot, 100 W grün:** Min-Wert `0`, Max-Wert `100`, bester Wert `100`.
- **Beispiel 3 — −50 W rot, 0 W grün, 100 W rot:** Min-Wert `-50`, Max-Wert `100`, bester Wert `0`.

> **Die Grenzen gelten für den Rohwert des Datenpunkts**, nicht für die angezeigte Stufe. Bei einem Datenpunkt in Watt ist `10000` also 10 kW.

> **Ein Messwert außerhalb der Spanne erweitert sie stillschweigend.** Liegt der Wert unter dem Minimum oder über dem Maximum, rechnet der Adapter mit dem Messwert als neuem Rand — die Farbe läuft also nicht in Rot „an", sondern der Verlauf wird gedehnt.

> Die Felder nehmen **jede** Zahl an. Liegt der Max-Wert unter dem Min-Wert, tauscht der Adapter die beiden Grenzen und **dreht den Verlauf um** — dann bekommt der *beste Wert* Rot.

> **Die beiden Farben bleiben gespeichert**, auch wenn ein Gradient-Modus sie ignoriert. Schaltet man die Skala später ab oder wechselt den Modus, sind sie wieder da. Ist **keine** *Farbe Max* gesetzt und die Skala aus, zeichnet das Panel das Symbol **weiß**.

> **Nachkontrolle bei Seiten aus der alten Tabelle:** Dort wurde die feste Farbe nur übernommen, wenn der Haken für die Farbskala ausdrücklich auf „aus" stand. Zeilen, deren Haken nie angefasst wurde, kommen **ohne** Farbe an und das Symbol ist weiß. Die Farbskala selbst gilt nur als übernommen, wenn der Haken gesetzt **und** alle drei Grenzen Zahlen waren. Nach einer [Migration](Migration) also die sechs Flächen einmal durchsehen.

## 5. Geschwindigkeit und Flussrichtung

Der Abschnitt **Geschwindigkeitsskala** steuert die Animation — sie läuft umso schneller, je größer die Leistung.

| Feld | Wirkung |
|---|---|
| **minimale Leistung** | Die Leistung, ab der sich der Punkt bewegt. Vorgabe 0. Beide Grenzen zählen mit ihrem **Betrag**: Ein Feldpaar −4000 … 4000 für eine Batterie ist dasselbe wie 0 … 4000. |
| **maximale Leistung** | Die Leistung, bei der die Animation mit **100 %** läuft, also am schnellsten. Vorgabe 10000. Dazwischen wächst die Geschwindigkeit gleichmäßig mit dem Betrag der Leistung. |
| **Flussrichtung umkehren** | Dreht die Laufrichtung um — für Flüsse, deren Datenpunkt das Vorzeichen andersherum führt. |

**Bei 0 steht der Punkt immer still**, unabhängig von den beiden Grenzen. Die Laufrichtung kommt allein aus dem **Vorzeichen**: Ein negativer Messwert lässt den Punkt in die andere Richtung laufen, der Haken *Flussrichtung umkehren* dreht beides um.

Dabei ist das Vorzeichen eine **Richtung auf dem Bildschirm**, kein Fluss zum Haus: Ein positiver Wert bewegt den Punkt im Querformat nach links und im Hochformat nach oben — bei den drei Flächen links also **vom Haus weg**, bei den dreien rechts **zum Haus hin**.

> Im Modus **Nur Icon und Wert** gibt es diesen Abschnitt nicht: keine Linie, kein Punkt, keine Richtung. Die gespeicherten Grenzen bleiben erhalten und gelten wieder, sobald die Fläche auf *Fluss* zurückgestellt wird.

> **Über der maximalen Leistung rechnet der Adapter weiter**, begrenzt den Wert aber auf die **±120**, die die Anzeige versteht. Unter der minimalen Leistung steht der Punkt still statt rückwärts zu laufen. Beide Grenzen gelten für den **Rohwert** des Datenpunkts.

## 6. Die beiden Hauswerte

Über und unter dem Haussymbol steht je ein Wert, eingerichtet über die Flächen **Haus oben** und **Haus unten**. Beide Dialoge kennen nur **Datenpunkt für Leistung Haus oben** bzw. **Haus unten**, **Nachkommastellen** und **Einheit** — kein Symbol, keinen Namen, keine Farbe, keine Animation.

Die **Einheit** ist hier ein freies Textfeld: `W`, `kWh`, `%`, `€` — was im Datenpunkt steht, wird unverändert angehängt. Einzige Ausnahme ist **Haus unten** mit eingeschalteter [interner Summe](#7-die-interne-summe): dort bleibt die Auswahl W, kW oder MW, weil die Summe nackte Leistungswerte addiert.

Üblich: oben der aktuelle Verbrauch des Hauses, unten die Bilanz oder die Einspeisung.

> ⚠️ **Die Hauswerte rechnen nicht um und kürzen nicht.** Anders als die sechs Flächen bekommen sie keine automatische Einheitenstufe und keine Platzprüfung: Der Adapter formatiert den Rohwert mit den eingestellten Nachkommastellen und hängt die gewählte Einheit unverändert an. Die Einheit muss hier also zu dem passen, was im Datenpunkt steht — aus 1234,5 W wird hier **nicht** 1.2 kW, sondern `1234,5 W`.

> Nebeneffekt derselben Rechnung: Die Hauswerte schreiben das Dezimal**komma** (`1234,5 W`), die sechs Flächen einen Dezimal**punkt** (`1.2 kW`).

## 7. Die interne Summe

Statt eines eigenen Datenpunkts kann **Haus unten** eine Summe aus den sechs Flüssen zeigen. Dafür den Haken **Interne Summe verwenden (Haus unten)** setzen; das Feld für den Datenpunkt verschwindet, stattdessen erscheint die Mehrfachauswahl **Slots, die in die Summe eingehen** mit den Einträgen **Leistung 1** bis **Leistung 6**.

<img alt="Dialog Haus unten mit eingeschalteter interner Summe und der Mehrfachauswahl der Flächen" src="../Pictures/cardPower/cardpower-04-haus-unten.png" width="100%"/>

Die ausgewählten Flächen werden **addiert**, die übrigen zählen als null. Negiert wird nichts: Die Auswahl entscheidet allein darüber, welche Flächen überhaupt in die Summe eingehen.

> **Leere Auswahl bedeutet „alle sechs".** Setzt man den Haken und wählt nichts aus, summiert der Adapter **alle** Flächen. Der Haken liefert also sofort ein Ergebnis, das man so nicht ausgewählt hat.

> **Die Summe addiert Rohwerte.** Sie rechnet keine Einheiten um: Eine Fläche in kW und eine in W werden als nackte Zahlen addiert. Auch *Flussrichtung umkehren* wirkt nicht auf die Summe — der Haken dreht nur die Animation, nicht das Vorzeichen des Summanden. Wer eine Bilanz braucht, deren Teile verschiedene Vorzeichen haben, muss das im Datenpunkt selbst abbilden.

## 8. Was auf dem Panel ankommt

Die Karte ist fest aufgebaut: Überschrift, Haussymbol mit zwei Werten, sechs Flüsse mit Symbol, Name, Wert und Animation. Aktualisiert wird höchstens alle zwei Sekunden.

<img alt="Haus mit den beiden Werten" src="../Pictures/pagePower/pagePowerHome.png" width="100%"/>

> **Für den Wert einer Fläche stehen sechs Zeichen zur Verfügung.** Reicht der Platz nicht, rechnet der Adapter selbsttätig auf die nächstgrößere Einheit hoch — oder bei sehr kleinen Werten herunter — und **kürzt notfalls die Nachkommastellen**. Die Einstellung *Nachkommastellen* ist damit ein Wunsch, keine Zusage: Aus `1234.5 W` wird eher `1.2 kW`. Das gilt **nur für die sechs Flächen mit eingeschalteter automatischer Einheit**, nicht für die Hauswerte (siehe [Abschnitt 6](#6-die-beiden-hauswerte)) und nicht für Flächen, bei denen *Einheit automatisch anpassen* aus ist — dort kommt der Wert so an, wie er formatiert wurde, und läuft bei Überlänge über.

> **Auf der Karte ist nichts bedienbar.** Die Energie-Seite hat keine Seitenelemente und keine Popups; anklickbar sind nur die Navigationspfeile des Panels.

## 9. Panel-Zuweisung und Navigation

Panel, Navigationsziele, *Startseite*, *Versteckt* und *Verhalten des Screensavers* liegen in der rechten Spalte, beschrieben unter [PageConfig – Übersicht](PageConfig#panelzuweisung-und-navigation).

Der Verweis **Dokumentation** unten links im Tab baut seine Adresse aus dem **gewählten Seitentyp** — bei **Leistung** führt er auf diese Seite. Steht der Filter auf *Alle* oder *Hauptseiten*, richtet er sich nach dem Kartentyp des ausgewählten Eintrags.

Soll eine Seite, die heute noch aus einem Skript kommt, hier verwaltet werden, führt der Weg über die [Migration](Migration). Dort stehen auch die Regeln für Seiten, die aus der alten Tabelle *Page Power* übernommen wurden, und warum der Adapter so lange warnt, wie die Navigation noch aus dem Skript stammt.

## Fallstricke

- **Die Einheit beschreibt den Datenpunkt, nicht die Anzeige.** **kW** bei einem Watt-Datenpunkt liefert Werte um den Faktor 1000 zu hoch. Die Stufe der Anzeige wählt der Adapter selbst.
- **`common.unit` am Datenpunkt wird im Betrieb ignoriert.** Es zählt allein die Auswahl im Dialog; die Einheit des Objekts floss nur einmalig bei der [Migration](Migration) ein.
- **Tri- und Quad-Gradient ignorieren die eigenen Farben.** Grün sitzt auf dem *besten Wert*, Rot auf **beiden** Rändern. Wer eigene Farben will, nimmt *Gemischt*, *Farbton* oder *CIE*; wer nur einen Anstieg von Rot nach Grün will, setzt den *besten Wert* auf das Maximum (Beispiel 2).
- **Bester Wert und Max-Wert auf demselben Wert sind erlaubt, aber heikel.** Trifft der Messwert diesen Wert genau, rechnet der Adapter mit einer Division durch null und die Farbe ist für diesen Takt unbestimmt. Ein kleiner Abstand zwischen den beiden Feldern vermeidet das.
- **Alle Grenzen für Farbe und Geschwindigkeit gelten für den Rohwert** des Datenpunkts, nicht für die Einheit, die das Panel zeigt.
- **Zwei positive Grenzen sind eine Totzone.** Steht die *minimale Leistung* über 0, steht der Punkt bei jedem Betrag darunter still — gewollt für Flüsse, die nur ab einer Mindestleistung angezeigt werden sollen.
- **Ohne *Farbe Max* und ohne Farbskala ist das Symbol weiß.** Bei Seiten aus der alten Tabelle ist das der Normalfall, wenn der Haken für die Farbskala dort nie angefasst wurde.
- **Ein Messwert außerhalb der Farbskala dehnt sie**, statt am Rand stehen zu bleiben — die Farben verschieben sich dann für alle anderen Werte mit.
- **Eine Energie- oder Prozent-Fläche im Modus *Fluss* läuft mit Vollgas.** Die Geschwindigkeitsskala rechnet mit dem Rohwert; 5836 kWh liegen über jeder sinnvollen *maximalen Leistung*, der Punkt läuft also dauerhaft mit 100 %. Solche Flächen gehören auf *Nur Icon und Wert*.
- **Die automatische Einheit versteht nur Leistung.** Sie liest das erste Zeichen der Einheit als SI-Vorsatz — jede Einheit, die mit f, p, n, µ, m, k, M, G, T oder P beginnt, wird umgerechnet und verstümmelt (`Pa`, `min`, `m³`). Für alles außer W/kW/MW den Haken *Einheit automatisch anpassen* ausschalten.
- **Die Hauswerte kürzen nicht und rechnen nicht um.** Ein zu langer Wert läuft dort über, und eine falsche Einheit fällt nicht auf, weil niemand sie prüft.
- **Die Einheit der Hauswerte darf kein Leerzeichen enthalten.** Panel und Web-Panel trennen Zahl und Einheit am Leerzeichen — aus `kW h` würde am Panel `kW`. Der Dialog entfernt Leerzeichen deshalb beim Tippen. Auf dem Hochkant-Panel (us-p) ist das Einheitenfeld nur 35 Pixel breit; `kWh` bricht dort auf zwei Zeilen um.
- **Haken für die interne Summe ohne Auswahl summiert alle sechs Flächen.**
- **Die interne Summe addiert nackte Zahlen** — gemischte Einheiten und *Flussrichtung umkehren* bleiben dabei unberücksichtigt.
- **Ohne Datenpunkt bleibt eine Fläche am Panel leer**, ohne Hinweis im Admin.
- **Die Dialoge kennen kein Abbrechen.** Jede Eingabe wirkt sofort; nur *Datenpunkt für Leistung* und *Icon* brauchen eine laufende Instanz, alles andere ist auch bei gestoppter Instanz veränderbar.
- **Das Ziehen der Flächen braucht eine laufende Instanz** und ein Zeigegerät; die beiden Hausfelder lassen sich nicht tauschen.
