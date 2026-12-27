# R1 bis R6 · Versuch zur semantischen Programmanalyse

Stand 27.12.2026. Ausgangsrevision und Umgebung stehen im
[Baseline-Protokoll](../benchmarks/v2/BASELINE.md). Es gab keine externe
Begutachtung. Die Aufzeichnung orientiert sich an den
[Hinweisen der BSFZ](https://www.bescheinigung-forschungszulage.de/hilfen-zur-antragstellung).
Sie belegt weder Förderfähigkeit noch Neuartigkeit. Eine formale Vorregistrierung
liegt nicht vor. Die Zielwerte stammen aus dem Arbeitsauftrag.

## Verfahren und Abgrenzung

A sucht Textmuster. B ordnet Importnamen und Aufrufsyntax pro Datei zu.
C ist die unveränderte Bestandsanalyse mit TypeChecker. D kombiniert deren
Beobachtungen mit einer zweiten, begrenzten Wertverfolgung. E berechnet D für
geänderte Gruppen neu. Die TypeScript Compiler API ist eine gemeinsame Grundlage
von B bis E. Damit ist C eine Vergleichsmethode mit eigenen Auflösungsregeln,
kein unabhängiger Test des TypeScript-Compilers als Produkt.

Das Ziel ist die Identität einer API an einer Quellstelle. Der Datensatz
enthält weder eine Exploitabilitätsentscheidung noch ein Laufzeitversprechen.
Die optionale Advisory-Zuordnung bleibt in v1. Es gibt keine Kopplung an Cradle,
keine SBOM-Erzeugung und keine Compliance- oder Artefaktbewertung.

## R1 · Semantische Symbolidentität

**Stand und Frage.** Der [TypeChecker](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API)
liefert Symbole trotz lokaler Umbenennung. Welche Identität lässt sich nach
Destrukturierung, Objektkopie und dynamischer Auswahl ohne installierte
Typdeklarationen noch belegen? Bei Aliasbildung können Schreibzugriffe über
einen zweiten Namen die scheinbar konstante Bindung entwerten.

**Hypothese und Alternativen.** Mindestens 97 % Recall im bekannten
Belastungstest. Zur Wahl standen die bestehende direkte Auflösung, ein
globaler Aufrufgraph und eine lokale Rückverfolgung. D folgt Eigenschaftspfaden
rückwärts, prüft spätere Überschreibungen zuerst und unterscheidet Schreibzugriff,
Übergabe und reine Auswahl. Die Grenzen von 24 Ebenen und 256 Besuchen dienen
der Terminierung. Sie sind keine geschätzten Wahrscheinlichkeiten.

**Versuch und Befund.** Auf 32 unveränderten Belastungsfällen findet C 15/16,
D 16/16 positive Fälle. Es gab bei D keinen positiven Fehlalarm und eine
Enthaltung auf einem negativen Fall. Ein erster Kontrolllauf verlor die
exportierte Tabelle EXT-015. Eine gezielte Aliasauflösung über die lokale
Deklaration stellte sie wieder her. Ein innerer Spread mit lokaler
Überschreibung erzeugte im Zwischenschritt einen falschen Treffer. Der Test
steht in semantic.test.ts. Die eigene Bibliothek wird nicht ausgeführt.
Aliaswechsel über Objektheaps, Proxy-Traps und globale Seiteneffekte bleiben offen.

## R2 · Frameworkübergreifende Abstraktion

**Stand und Frage.** [Vue Language Tools](https://github.com/vuejs/language-tools)
nutzen Volar für Vue-Sprachwerkzeuge. Können Compilerpositionen, Ereignisreferenzen
und implizite Bindungen über mehrere Oberflächen in einer Darstellung erhalten
bleiben? Ein JSX-Tag, ein Event-Handler und ein Aufruf haben unterschiedliche
Bedeutung. Ein Versatz in generiertem Code kann die Funktionsidentität erhalten
und dennoch die falsche Quellstelle liefern.

**Hypothese und Alternativen.** Mindestens 98 % exakter Recall für die
historischen Positionsmarker. Gegenüber getrennten AST-Auswertern wird ein
gemeinsames Site-Modell mit Adapter, ursprünglicher UTF-16-Position, Art,
Zustand, Qualität und Grund geprüft. Vue verwendet die bestehenden beiden
Compiler. JSX-Tags werden Referenzen. Nuxt verwendet Dateikonventionen und Vue.
Svelte projiziert einfache Skripte und flache Ausdrücke. Komplexe Blöcke
liefern eine Diagnose. Der Verzicht auf die Svelte-Laufzeit begrenzt die Abdeckung.

**Versuch und Befund.** Aus 24 Projekten werden Marker vor der Analyse entfernt.
Paket, Export, Pfad, Zeile und Spalte müssen gleichzeitig stimmen. C erreicht
50/53, der erste D-Lauf 51/53. Beide neuen Auslassungen in POS-24 betrafen
synthetische Aliasbindungen. Nach Trennung künstlicher Bindungen von
Schreibzugriffen erreicht D auf denselben bekannten Fällen 53/53 ohne Zusatztreffer.
Die Transferprobe verfehlt einen Svelte-Block. Nuxt-Autoimporte und Präprozessoren
sind keine zuverlässig abgebildeten Fälle. Eine vollständige Äquivalenz der
Frameworks folgt aus diesen Messungen nicht.

## R3 · Quantitative Unsicherheitsmodellierung

**Stand und Frage.** Der v1-Checker kann auf eine Entscheidung verzichten.
Wann ist eine Herkunft bei fehlenden Typen, alternativen Callback-Argumenten
oder nach Übergabe an fremde Funktionen noch bestimmbar? Ein Verzicht kann
sowohl erwünschte Vorsicht als auch ein Fehler sein.

**Hypothese und Alternativen.** Mindestens 90 % der unbestimmbaren Fälle
erkennen. Anstelle unkalibrierter Zahlen werden beobachtbare Regeln verwendet.
CONFIRMED_STATIC erfordert eine statische Bindung. PROBABLE steht bei
übereinstimmenden beobachteten Parameterquellen, POSSIBLE bei konkurrierenden
Argumenten oder indirekten Modulpfaden. UNKNOWN kennzeichnet fehlende
Eindeutigkeit. NOT_OBSERVED beschreibt fehlende Evidenz im Umfang der Analyse.
Die Kategorie eines Imports sagt nichts über eine Ausführung aus.

**Versuch und Befund.** In der Aufrufwertung zählt ausschließlich ein bestätigter
Aufruf positiv. Kandidaten werden als Enthaltung gewertet. Eine Enthaltung
auf einem positiven Sollwert ist ein FN, auf einem negativen weder TN noch FP.
Die Erkennung von UNKNOWN hat einen eigenen Nenner. Diagnosen oder nicht
zugeordnete UNKNOWN-Einträge können eine Enthaltung für das ganze Projekt
auslösen. Die Konfusionszählung unter calibration betrifft den abgefragten
Aufruf, nicht alle einzelnen Sites.

Im Belastungstest steigt die Zahl korrekt erkannter unbestimmbarer Fälle
von 3/6 auf 6/6. EXT-017 bleibt konservativ offen. Bei der ersten synthetischen
Validierung erreichte D nur 48/96. Ein dynamischer Schlüssel unterhalb einer
weiteren Eigenschaft hinterließ keine Evidenz. Nach der Korrektur ergeben sich
96/96 auf den nun bekannten Fällen. In der späteren Transferprobe waren
3 bestätigte Treffer richtig, beide PROBABLE-Fälle tatsächlich positiv,
der eine POSSIBLE-Fall unbestimmbar, 3/5 UNKNOWN unbestimmbar und 4/5
NOT_OBSERVED negativ. Insgesamt 4/4 unbestimmbare, aber nur 3/8 positive
Fälle richtig. Die kleinen Zellen erlauben keine Wahrscheinlichkeitskalibrierung.

## R4 · Semantische API-Evolution

**Stand und Frage.** Der Compiler enumeriert Modul-Exporte und Deklarationen.
Wie lässt sich eine Strukturänderung unter Aliasnamen und Überladungen
Verbrauchern zuordnen? Die Zulässigkeit eines Aufrufs hängt von konkreten
Argumenten und lokalem Typkontext ab. Änderungen der Schreibweise allein
können irreführend sein.

**Hypothese und Alternativen.** Normalisierte Exportoberflächen sollen reine
Parameternamenswechsel von Formänderungen unterscheiden. Alternativen sind
Text-Diff und vollständige Typprüfung beider Projektvarianten. Der Prototyp
vergleicht selbständige Deklarationen, einschließlich generischer Parameter,
und verknüpft Kandidaten mit Quellstellen. Bei internen Modulen wird nur die
erste Importkante nach Symbol gefiltert, danach zählt die Modulabhängigkeit.

**Versuch und Befund.** Acht vor der Auswertung definierte Paare mit Entfernung,
Parameternamen, Constraint, Parameterzahl, Rückgabe, Überladung, Ergänzung und
Alias stimmen in den Änderungscodes überein. Das Beispiel api-change ergibt
drei Änderungszeilen für zwei Exporte. Ein leerer oder externer Barrel kann
keine vollständige Oberfläche garantieren. Externe Weiterleitungen werden
abgewiesen. Überladungen werden in Reihenfolge verglichen, sodass Umordnungen
zusätzliche Unterschiede liefern können. Keine Messung realer Migrationskosten,
keine Aussage zur Substituierbarkeit und kein automatisches Umschreiben.

## R5 · Inkrementelle Programmanalyse

**Stand und Frage.** Die Compiler API bietet auch Builder-Programme. Sind
wiederverwendete Resultate bei geänderten Exporten, gelöschten Dateien und
gemeinsamem Manifest gleich einer vollständigen Analyse? Ein reiner Dateicache
übersieht Verbraucher geänderter Re-Exporte.

**Hypothese und Alternativen.** Vollständige Ergebnisgleichheit. Statt eines
persistenten Dateicaches speichert E die letzte Generation zusammenhängender
Importgruppen im Speicher. Quellen und Pfade bilden den Schlüssel.
Gruppen werden vor jeder Bearbeitung erneut bestimmt. Das gemeinsame Manifest
wird berücksichtigt und Abwesenheit nur über alle Gruppen übernommen.
Konfigurationen, deklarative Quellen, SFCs und dynamische Lader können auf
eine gemeinsame Gruppe zurückfallen. Das reduziert das Risiko veralteter
Bindungen auf Kosten der Wiederverwendung.

**Versuch und Befund.** Eine erste Quelldatei wird durch einen festen Export
ersetzt, anschließend wird der vollständige Fall wiederhergestellt. Ein
unabhängiges Modul bleibt erhalten. D und E liefern in 1.200/1.200 Vergleichen
identisches kanonisches JSON einschließlich Diagnosen. In 463 Fällen wurde
mindestens ein Teil wiederverwendet. Der Rest enthält auch vollständige
Neuberechnungen. In der ersten Fassung sahen nur D/E das unabhängige Modul.
In der Revision erhalten A–E dieselbe abschließende Eingabe. Unit-Tests ergänzen
Löschung, Zyklen, Manifestabdeckung und Manipulation des zurückgegebenen Berichts.

Separater lokaler Lauf auf Apple M4 Pro, Node 26.15.1, 40 unabhängige Module,
20 Änderungen nach Kaltstart mit wechselnder Reihenfolge. Median D 3,501 ms,
E 0,454 ms. Der erste E-Aufbau dauerte 42,258 ms. Heap und RSS sind Stichproben
des gemeinsamen Prozesses, keine getrennten Spitzenwerte. Die Anordnung
begünstigt den Cache. Eine Beschleunigung realer Monorepos ist offen.

## R6 · Unabhängige experimentelle Validierung

**Stand und Frage.** [Jelly](https://github.com/cs-au-dk/jelly) analysiert
unter anderem Aufrufgraphen und Bibliotheksmuster. Eine Aufrufkante zu einer
Implementierung und ein importierter Export am Quellort haben verschiedene
Sollwerte. Vue Language Tools adressieren auch Sprachdienst- und Typfragen.
Hier wurden beide Systeme methodisch eingeordnet. Es gab keinen vergleichbaren
direkten Leistungslauf. B und C bilden ausführbare TypeScript-API-Kontrollen.

**Hypothese und Alternativen.** Die Verbesserungen sollen sich auf fremde
Quellen übertragen. Eine zufällige Aufteilung ähnlicher Textvarianten würde
die Verwandtschaft der Fälle verdecken. Stattdessen werden drei disjunkte
Gruppen zu je acht Ausdrucksfamilien mit acht Herkunftsformen und sechs
Kontexten kombiniert. Das ergibt 1.152 unterschiedliche Eingaben und keine
1.152 unabhängigen Stichproben. A ist durch die häufigen Umbenennungen im
Generator benachteiligt. Der zweite Transferblock enthält 16 handgeschriebene
Fälle mit anderen Aufgabentypen. Die Methode wurde danach nicht auf diese
Resultate angepasst. Ersteller und Auswerter sind nicht unabhängig.

**Erste Auswertung und Fehlversuche.** Im ersten D-Lauf lag der Recall auf
den Validierungsfamilien bei 168/192. Die 24 Auslassungen betrafen projizierte
Spread-Überschreibungen. In der Revision ergeben sich 192/192. Die untersuchten
Familien sind damit Entwicklungsdaten. Folgende Zahlen werden getrennt berichtet.

| Verfahren      | Bekannte Belastungsfälle TP/16 | Unbestimmbar /6 | Transfer TP/8 | Transfer FP | Transfer unbestimmbar /4 |
| -------------- | -----------------------------: | --------------: | ------------: | ----------: | -----------------------: |
| A Text         |                              3 |               0 |             3 |           1 |                        0 |
| B Syntax       |                              2 |               0 |             0 |           1 |                        1 |
| C bisher       |                             15 |               3 |             2 |           0 |                        3 |
| D erweitert    |                             16 |               6 |             3 |           0 |                        4 |
| E inkrementell |                             16 |               6 |             3 |           0 |                        4 |

Die Auslassungen bei D im Transfer betreffen zwei injizierte Werte, einen
überladenen Callback, einen Promise-Handler und einen Svelte-Block. Eine
Gesamtzahl über alle generierten Varianten würde diese Schwäche verdecken.

**Quellenkontrolle.** Der erste Pilot mit vier positiven Positionen aus
[ESLint](https://github.com/eslint/eslint), [glob-parent](https://github.com/gulpjs/glob-parent)
und [is-glob](https://github.com/micromatch/is-glob) lieferte 2/4. Der Checker
führt bestimmte CommonJS-Variablen in JS als Alias ohne valueDeclaration.
Nach Berücksichtigung der Deklarationsliste stimmen 4/4. Das ist eine Nachmessung.
Für die weitere Kontrolle wurden vor dem Lauf 13 positive und zwei negative
Quellstellen aus [Ajv](https://github.com/ajv-validator/ajv),
[ajv-formats](https://github.com/ajv-validator/ajv-formats),
[find-up](https://github.com/sindresorhus/find-up) und
[locate-path](https://github.com/sindresorhus/locate-path) markiert.
C, D und E stimmen an allen 15 Stellen überein. Daraus ergibt sich kein
messbarer Vorteil für D auf dieser Teilmenge. Es wurden einzelne unveränderte
JS/TS-Quelldateien der bereits gesperrten Projektabhängigkeiten statisch gelesen.
Keine Installation in Prüfprojekten, keine Ausführung der Proben, keine
Weitergabe von Quellkopien. Die Auswahl ist klein und gezielt. Es fehlen eine
verblindete Fremdannotation und eine vollständige Erhebung ganzer Projekte.

## Reproduktion und Nachweise

- `pnpm research:verify` kontrolliert v1. `pnpm research:v2:verify` regeneriert
  acht deterministische Dateien im Speicher und vergleicht SHA-256 mit
  [der Revision](../results/v2/revised). Der [erste Lauf](../results/v2/initial)
  bleibt getrennt. Eingaben, Identitäten und Sollwerte stehen in
  [benchmarks/v2](../benchmarks/v2). Die Methode verwendet den eingefrorenen
  v1-Unterbau und weist einen separaten Digest für die v2-Quellen aus.
- `pnpm research:v2` schreibt neue lokale Ergebnisse unter artifacts.
  `pnpm research:v2:profile` erfasst Dauer und Speicher getrennt. Siehe
  [Rohmessung](../results/v2/profiles/edits.json). Der Positionsvergleich
  verwendet die alten Marker ohne Änderungen. Die Quellenkontrolle benötigt
  das pnpm-Layout des festgeschriebenen Workspaces.
- Messkonzeption, Hypothesen und Auswertung sind separat von CLI,
  Paketierung, Formatierung, CI und Dokumentationspflege zu betrachten.
  [Zeiterfassung](../ZEITERFASSUNG.csv) bleibt ausschließlich manuell.

Die [Anleitung zur Rekonstruktion](../benchmarks/v2/BASELINE.md) beschreibt
die separat geprüfte erste Methode. Nur die revidierte Variante wird vom
aktuellen v2-Verifikationsbefehl verglichen.
