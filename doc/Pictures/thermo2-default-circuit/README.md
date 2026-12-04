# cardThermo2: default heating circuit

A cardThermo2 page with several heating circuits normally shows the circuit you selected last
(after an adapter start the first one). You can choose instead which circuit is shown when the
page is opened – on the page itself and, differently, on every page link to it. So a room page can
jump straight to "its" circuit without copying the heating page for each room.

## On the heating page

1. Open the cardThermo2 page in **Page configuration**.
2. Below the panel preview, choose **Default heating circuit**.
   - **Last selected** (empty entry): the page keeps the circuit chosen last.
   - A circuit: this circuit is shown every time the page is opened. You can still switch
     circuits on the panel while the page is open.
3. The list shows the circuits exactly like the tabs above the panel preview, with the same
   number and name: an air conditioner (airCondition channel) appears twice, once for heating
   and once for cooling; circuits without data source are left out. The field only appears when
   this list has at least two entries.

![Default heating circuit](01-thermo2-default-circuit.png)
![Selection](02-thermo2-default-circuit-open.png)

## On a page link

1. Create a page link (card type "Page link") and choose the heating page as **Linked page**.
2. Below it, choose **Heating circuit**.
   - **Like linked page** (empty entry): the setting of the heating page applies.
   - A circuit: the link opens this circuit. Each link remembers its own last selected circuit.
3. The list is the same as on the heating page (tabs of the linked page). The field only appears
   when the linked page is a cardThermo2 page with at least two circuits in this list.
   Choosing another linked page clears the selection.
4. If the selected circuit no longer exists on the linked page (e.g. circuits were removed),
   a warning is shown. The panel then keeps the circuit selected last.

![Heating circuit of a link](04-page-link-circuit.png)
![Selection](05-page-link-circuit-open.png)
![Warning](06-page-link-circuit-invalid.png)

## Check table

Test data in the dev server: `heizkreise` (stored: air conditioner "Büro" with cooling name
"Büro kühlen", HK1, HK2, a circuit without channel, a thermostat without name, HK4 – six tabs,
default "4: HK2"), `thermo1` (1 circuit), links `zz_link_heizung_ok` (→ heizkreise, circuit
"5: Thermostat"), `zz_link_heizung_bad` (→ heizkreise, stored circuit 8), `zz_link_thermo1`
(→ thermo1).

| Picture | Scenario | Expected / result |
| --- | --- | --- |
| 01 | heating page with air conditioner and 5 further circuits (one without channel) | tabs "1: Büro", "2: Büro kühlen", "3: HK1", "4: HK2", "5: Thermostat", "6: HK4"; field "Standard-Heizkreis" shown, value "4: HK2" – ok |
| 02 | selection opened | "Zuletzt gewählter", then the six entries with the text of the tabs – ok |
| 03 | heating page with 1 circuit | no field – ok |
| 04 | link to the page with the air conditioner | field "Heizkreis" below "Verknüpfte Seite", value "5: Thermostat", no warning – ok |
| 05 | selection of the link opened | "Wie verknüpfte Seite", then the six entries of the tabs – ok |
| 06 | link with stored circuit 8 | empty entry shown, warning "Heizkreis 8 gibt es … nicht (mehr)" – ok |
| 07 | link to the page with 1 circuit | no field – ok |
| 08 | link: target changed to thermo1 and back | field hidden for thermo1, afterwards "Wie verknüpfte Seite" (selection cleared) – ok |
