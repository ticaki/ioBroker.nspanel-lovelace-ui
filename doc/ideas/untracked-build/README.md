# Build-Ergebnisse nicht mehr im Git – Vorschlag

Stand 2026-12-10. **Nicht umgesetzt – muss besprochen werden.** Der Umbau ist vorbereitet und lokal erprobt
(Branch `chore/untrack-build`, zwei Commits `4403b2c79` und `723a2345f`, nur lokal, nicht gepusht, kein PR). Auf `main`
ist nichts geändert, dort gilt weiter: vor dem Push bauen und die Build-Ordner mitcommitten.

## Worum es geht

Heute liegen drei Build-Ergebnisse im Git:

| Ordner | Quelle | Befehl | Dateien |
|---|---|---|---|
| `build/` | `src/` | `npm run build` | 270 |
| `admin/custom/` | `src-admin/` (React, Vite) | `npm run build:admin` | 39 |
| `www/` | `src-web/` (Web-Panel, Vite) | `npm run build:web` | 65 |

Das sind 374 Dateien mit rund 118.800 Zeilen. Die Folgen kennen wir:

- Parallele PRs laufen in Konflikte in `build/*.js.map`, `admin/custom/` und `www/`; nach jedem Merge heißt es
  `main` reinmergen, neu bauen, Build committen.
- Ein vergessener Build liefert bei der Installation von GitHub alten Code aus, ohne dass es jemand merkt.
- Nach Dependabot-Merges bleiben die eingecheckten Bundles auf dem alten Stand.
- Jeder Diff ist um die Build-Dateien aufgebläht.

Der Vorschlag: Die drei Ordner kommen in die `.gitignore`, werden lokal und in der CI gebaut und nur noch über npm
ausgeliefert.

## Wie ioBroker das vorsieht

- **Offizieller Weg:** Ordner ignorieren, aus dem Index nehmen und `common.nogit: true` in die `io-package.json`. Der
  repochecker verlangt genau das (E5019: „Please commit "build/*" tree to github or set "common.nogit" attribute to
  true“). Getrackt und zugleich ignoriert ist ein Fehler (E9007/W9008).
- **Kein `prepare`-Skript als Ausweg:** Der repochecker (E0094) und `test:package` aus `@iobroker/testing` ab 6.0.0
  lehnen `prepare`, `install` und `postinstall` ab. Außerdem bricht ein `prepare`/`prepack` den dev-server, weil er
  die ganze Ausgabe von `npm pack` als Dateinamen nimmt (mit npm 11.21.3 nachgestellt).
- **Beide Varianten sind zulässig.** Die create-adapter-Vorlage checkt `build/` bis heute ein; kein Check schlägt an,
  nur weil der Ordner eingecheckt ist.
- **Adapter, die es so machen:** shelly, matter, s7, ring – alle mit `nogit: true`. shelly ist uns am ähnlichsten
  (`src-admin/` mit eigener `package.json`, Vite, Ergebnis nach `admin/custom`), matter nutzt denselben dev-server
  0.8.0.

### TypeScript direkt ausführen – geht derzeit nicht

Statt `build/` auszuliefern, könnte `main` auf `src/main.ts` zeigen: js-controller und dev-server starten `.ts`-Mains
selbst, ein Build für den Adapter-Code entfiele, und die Installation von GitHub bliebe möglich (nur `admin/custom/`
und `www/` bräuchten weiter Vite). Erprobt am 2026-12-10 – **scheitert derzeit**:

- Der js-controller (bis einschließlich 8.0.0) transpiliert über `@alcalzone/esbuild-register` 2.5.1-1 mit
  esbuild 0.11.23 (2021). Das versteht weder `import { type X }` (64 unserer Dateien) noch `satisfies` (1 Stelle).
- Mit diesen beiden Stellen umgeschrieben läuft der Adapter direkt aus `src/main.ts`.
- Im Forumsthema zur js-controller-8-Beta angefragt, ob esbuild aktualisiert wird. Bis dahin keine Option.

## Einschränkungen

### 1. Keine Installation von GitHub mehr

Das ist der eigentliche Preis. Der js-controller reicht `user/repo#sha` nur an `npm install` weiter und baut nichts.

| | Verhalten ohne eingechecktes `build/` |
|---|---|
| js-controller 7 | Installation läuft durch, der Adapter startet nicht („cannot find start file“); `nogit` wird auf der Kommandozeile nicht beachtet |
| js-controller 8 (Beta) | `iobroker url <github>` wird wegen `nogit` abgelehnt: „Adapter cannot be installed from GitHub … Install it from the repository or from npm instead“ |
| Admin | GitHub-Reiter ist für Adapter mit `nogit` gesperrt |

Betroffen sind alle, die heute Zwischenstände per `iobroker url ticaki/ioBroker.nspanel-lovelace-ui#<sha>` holen: Tim
auf dem produktiven ioBroker, Tom und Tester aus dem Forum.

Ersatzwege:

- **Vorabversion auf npm:** Ein Tag mit Bindestrich (z. B. `v2.10.0-alpha.1`) veröffentlicht der Deploy-Job automatisch
  unter dem npm-Tag `next`; Installation mit `iobroker.nspanel-lovelace-ui@next`. Jeder Teststand ist damit ein
  Release, braucht einen Tag und bleibt auf npm stehen.
- **Tarball:** `npm pack` lokal, dann im Admin „Aus Datei“ installieren. Davon rät ioBroker offiziell ab.

Aussage des Repository-Betreuers im Forum (2026-11-22): „Die einzige saubere Installationsart ist eine Installation
von (nicht mit) npm.“

Nebenbefund, nicht getestet: npm 12 setzt `allow-git` standardmäßig auf „none“. Auf Hosts mit npm 12 dürften
GitHub-Installationen damit ohnehin scheitern, egal ob `build/` eingecheckt ist. Node 24 bringt npm 11 mit.

### 2. Lokal muss gebaut werden, und der dev-server sagt nichts, wenn es fehlt

Nach einem frischen Clone, einem Branch-Wechsel oder in einem neuen Worktree fehlen die Bundles, bis einmal gebaut
wurde:

1. `npm run npm` (Abhängigkeiten in Wurzel, `src-admin`, `src-web`)
2. `npm run build:all`
3. einmalig `dev-server setup`
4. `npm run dev` bzw. `dev-server upload && dev-server watch`

Der dev-server baut selbst nur `npm run build`, nie Admin oder Web-Panel. Wer Schritt 2 vergisst, bekommt **ohne
Warnung** ein unvollständiges Paket (erprobt):

- `dev-server upload` endet mit Exit 0.
- Im Admin zeigen die Reiter rohe Schlüssel (`jc_tab_maintain` …), der Dialog meldet
  „Cannot import from custom/customComponents.js … Failed to load script resources“.
- Das Web-Panel liefert die Seite „Frontend missing … Build the frontend with `npm run build:web`“.
- Der Adapter läuft sonst normal, im Log steht nur `Custom: Language en not exist!`.

Dasselbe gilt für Worker-Worktrees: Bisher kamen die Bundles per Checkout mit, künftig nicht (`.worktreeinclude`
kopiert nur `.eslintcache`).

### 3. Watcher-Absturz bleibt und wird wahrscheinlicher

Der Lösch-Handler des `dev-server watch` hat kein try/catch. Wird bei laufendem Watch neu gebaut (`npm run build`,
`build:admin`, `build:web`), stirbt der dev-server an einem `ENOENT`. Das Problem besteht schon heute; es träte öfter
auf, weil die Bundles nicht mehr per Git kommen. Regel wie bisher: erst bauen, dann den dev-server starten.

Ein Profil im Symlink-Modus (`dev-server setup <profil> --symlinks`) überspringt Packen und Dateisync. Start,
Neubau und Neustart funktionieren damit (erprobt). Ob der Modus den Absturz vermeidet, ist nur aus dem Code
abgeleitet, nicht nachgestellt.

### 4. Einmalige Konflikte in offenen Branches

Jeder Feature-Branch, der Build-Dateien geändert hat, bekommt beim nächsten Merge von `main` Konflikte der Art
„geändert/gelöscht“. Lösung je Branch einmal: die Build-Dateien per `git rm` entfernen. Danach gibt es diese
Konflikte nie wieder.

### 5. Die CI muss alle drei Bundles bauen

Heute führt der Deploy-Job nur `npm ci` in der Wurzel und `npm run build` aus. Ohne Anpassung würde er ein npm-Paket
ohne `admin/custom/` und `www/` veröffentlichen, und `npm publish` meldet das nicht. Der Umbau braucht deshalb
zwingend die Workflow-Änderung aus dem nächsten Abschnitt.

Der neue Job `build-all` läuft auch auf Dependabot-PRs. Ändert ein Update generierte, getrackte Dateien
(`@mdi/svg` → Icon-Daten des Web-Panels; eslint/prettier → `adminShareConfig.ts`), wird der Job rot, bis die Dateien
neu erzeugt und committet sind.

### 6. Fehlermeldungen statt alter Stände

Ohne eingechecktes `build/` gibt es keinen alten Stand mehr als Rückfall. Ein Typfehler blockiert `dev-server upload`
und `watch`, und `test:e2e` ohne vorheriges `npm run build` scheitert mit `MODULE_NOT_FOUND`, statt mit veraltetem
Code zu laufen. Das ist gewollt, aber eine Umstellung.

## Was geändert würde

Alles Folgende liegt fertig auf `chore/untrack-build`.

| Datei | Änderung |
|---|---|
| `.gitignore` | `/build/`, `/admin/custom/`, `/www/` |
| Git-Index | 374 Build-Dateien entfernt (normaler Commit, die History bleibt) |
| `.gitattributes` | gelöscht, enthielt nur die drei `merge=ours`-Zeilen für Build-Ordner |
| `io-package.json` | `"nogit": true` in `common` |
| `.github/workflows/test-and-release.yml` | neuer Job `build-all`, Deploy installiert und baut alle drei Projekte |
| `doc/web-panel/ARCHITECTURE.md`, `.github/copilot-instructions.md` | Aussagen zu committeten Builds korrigiert |
| `README.md` | Changelog-Eintrag |

Bewusst unverändert: `package.json` (`main`, `files`, Skripte), `.releaseconfig.json`, `.worktreeinclude`. Das
`files`-Feld muss bleiben – nur seinetwegen ignoriert `npm pack` die `.gitignore`. In die Build-Ordner darf keine
eigene `.gitignore` gelegt werden, die würde trotz `files` greifen.

Kern der Workflow-Änderung:

```yaml
  build-all:
    needs: [check-and-lint]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: '24.x'
          cache: 'npm'
          cache-dependency-path: |
            package-lock.json
            src-admin/package-lock.json
            src-web/package-lock.json
      - run: |
          npm ci
          npm ci --prefix src-admin
          npm ci --prefix src-web
      - run: npm run build:all
      # schlägt fehl, wenn build/main.js, admin/custom/customComponents.js,
      # admin/custom/i18n/en.json oder www/index.html fehlen
      # schlägt fehl, wenn der Build getrackte Dateien verändert hat

  deploy:
    needs: [check-and-lint, adapter-tests, build-all]
    steps:
      - uses: ioBroker/testing-action-deploy@v1
        with:
          install-command: 'npm ci && npm ci --prefix src-admin && npm ci --prefix src-web'
          build: true
          build-command: |
            npm run build:all
            # dieselbe Existenzprüfung – sonst wird nichts veröffentlicht
```

Die Test-Matrix (`adapter-tests`, neun Zellen) baut weiter nur TypeScript, damit nicht jede Zelle zwei Vite-Builds
fährt. `build` in der `package.json` bleibt beim reinen Adapter-Build, damit der dev-server schnell startet.

## Erprobung (2026-12-09)

Frischer Clone des Branches ohne `node_modules` und ohne Build-Ordner, Node 24.23.0, npm 11.21.3, dev-server 0.8.0.
Es war kein Korrektur-Commit nötig.

| Nachgestellt | Ergebnis |
|---|---|
| Job `check-and-lint` ohne jeden Build (`npm ci`, `check`, `lint`, `test:package`) | grün |
| Job `adapter-tests` nur mit `npm run build` (`npm test`, `test:integration`) | grün, der Adapter startet ohne `admin/custom/` und `www/` |
| Job `build-all` (`npm ci` dreimal, `build:all`) | grün, 55 s; kein getracktes File verändert, zweiter Lauf stabil |
| `npm pack --dry-run` | 406 Einträge wie auf `main`, alle Namen ohne Hash identisch |
| `test:e2e` | grün, 128 bestanden, ohne Snapshot-Update |
| `test:e2e` nur mit `npm run build` | grün, 128 bestanden |
| Deploy-Build-Schritt als Shell, mit Negativfällen | grün; fehlendes `www/index.html` bricht mit Exit 1 ab |
| `dev-server setup` auf frischem Stand | grün (js-controller 7.2.5) |
| `dev-server upload` | grün, alle drei Ordner im Profil, `customComponents.js` per HTTP 200 |
| `dev-server watch` (ohne `-n`) | grün: Quelländerung → Neubau, Sync, Neustart in rund 4 s; Web-Panel erreichbar |
| `dev-server upload` ohne Bundles | läuft durch, Paket unvollständig (siehe Einschränkung 2) |
| `dev-server setup --symlinks` + `watch` | grün |

Ein Scheitern am dev-server ließ sich nicht nachstellen. Woran der frühere Versuch hing, ist nicht belegbar; im Git
gibt es davon keine Spur. Denkbar sind ein `prepare`-Skript, ein dev-server vor 0.4.0 (der baute vor dem Watch nicht)
oder der Fall „`build:all` vergessen“.

### Nicht geprüft

- Ein echter GitHub-Actions-Lauf (Cache mit drei Lockfiles, Runner), `npm publish` und das GitHub-Release.
- Die Ablehnung der GitHub-Installation durch `nogit` unter js-controller 8.
- Ein Lauf des release-script; `before_commit: npm run build` erzeugt dann nur noch ignorierte Dateien und ist eine
  reine Kompilierprüfung.
- `dev-server watch -n` (unser Normalfall `npm run dev -- -n`), `dev-server run` und `debug`.
- Admin und Web-Panel im Browser bei vorhandenem Bundle – nur per HTTP 200 geprüft.
- Der repochecker gegen den Branch (braucht einen gepushten Stand).

## Zu besprechen

1. **Verzichten wir auf die Installation von GitHub?** Davon hängt alles ab. Wenn ja: Wie kommen Tester an
   Zwischenstände – Vorabversionen unter `next` (wer taggt, wie oft) oder Tarball im Einzelfall?
2. **Zeitpunkt.** Sauber abgelehnt wird die GitHub-Installation erst ab js-controller 8; unter 7 läuft sie durch und
   der Adapter startet nicht. Warten, bis 8 verbreitet ist? Und möglichst dann umstellen, wenn wenige Feature-Branches
   offen sind (Einschränkung 4).
3. **`dev`-Skripte.** So lassen und nur dokumentieren (Branch-Stand), oder `npm run dev` um `build:all` erweitern
   (rund 45 s mehr je Start). `build` selbst auf `build:all` zu legen ist keine Option: Die Test-Matrix installiert
   nur die Wurzel-Abhängigkeiten und würde am Admin-Build scheitern.
4. **Worktrees.** `build/`, `admin/custom/` und `www/` in `.worktreeinclude` aufnehmen (bequem, aber der kopierte
   Stand passt nicht zwingend zum Branch) oder in jedem Worktree bauen?
5. **`build-all` als Pflicht-Check** für PRs, auch mit Blick auf Dependabot-Automerge?
6. **Symlink-Profil als Standard** für den dev-server, um Packen und Dateisync loszuwerden?
7. **Regeln nachziehen**, falls umgesetzt wird: `CLAUDE.md` (Abschnitt E2E nennt `admin/custom/` als Änderungsort),
   die Arbeitsregel „vor jedem Push bauen und Build mitcommitten“ und der Ablauf für parallele PRs entfallen.

## Quellen

- repochecker: `lib/M5000_Code.js` (E5019), `lib/M0000_PackageJson.js` (E0094), `lib/M9000_GitNpmIgnore.js`
  (E9007/W9008) in [ioBroker.repochecker](https://github.com/ioBroker/ioBroker.repochecker)
- create-adapter-Vorlage: [templates/_gitignore.ts](https://github.com/ioBroker/create-adapter/blob/master/templates/_gitignore.ts)
- dev-server 0.8.0: [src/index.ts](https://github.com/ioBroker/dev-server/blob/v0.8.0/src/index.ts) (`buildLocalAdapter`,
  `installLocalAdapter`, Dateisync)
- npm: [npm-packlist](https://github.com/npm/npm-packlist/blob/main/lib/index.js) („package.json means no .npmignore
  or .gitignore“), [pacote git.js](https://github.com/npm/pacote/blob/main/lib/git.js)
- js-controller: `packages/cli/src/lib/setup/setupInstall.ts` (`installAdapterFromUrl`), Issues #3119 und #3575,
  Changelog 8.0.0-beta.0
- Forum: [Thema 85906](https://forum.iobroker.net/topic/85906) (2026-11-22), Folge-Issue ioBroker.admin #3743
- Actions: `action.yml` von `ioBroker/testing-action-adapter@v1` und `ioBroker/testing-action-deploy@v1`
  (Eingaben `install-command`, `build`, `build-command`)
