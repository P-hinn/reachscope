# R1 bis R6 · Gegenprüfung und Übertragung

Die Messungen dieser Reihe begannen am 27.12.2026 unter Node 26.15.1,
TypeScript 6.0.3 und pnpm 12.31.0 auf macOS arm64. Die Messdateien führen
Zeitstempel in UTC. Der Ausgangspunkt ist
`3b4b9246c2f80460111251b6c465a8705b57efc1`. Das
[Quellmanifest](../benchmarks/reference/manifest.json) enthält die 44
benötigten ReachScope-Dateien. Die erste Prüfung gegen die früheren
Ergebnisdateien erfolgte vor den Änderungen. Die historische Implementierung
wird für weitere Wiederholungen getrennt übersetzt.

[Prüfplan](../benchmarks/v3/PROTOKOLL.md),
[weitere Quellstellen](../benchmarks/v3/HOLDOUT.md),
[Typprüfung](../benchmarks/v3/KONSUMENTEN.md) und
[Speicherprotokoll](../benchmarks/v3/SPEICHER.md) markieren unterschiedliche
Zeitpunkte und Kenntnisstände. Die folgenden Resultate sind lokale
Entwicklungsversuche. Die ursprünglichen Hypothesen und ihr Stand vor
der Messreihe stehen im [vorigen Bericht](04-semantik.md). Die Quelltexte
der Testprogramme wurden statisch eingelesen. Unter den Laufzeitkontrollen
wurden ausschließlich die vorhandenen, fest benannten Testprogramme ausgeführt.

## R1 · Symbolidentität

**Frage und Alternative.** Bei gleicher Schreibweise können Name, Wert und
Modulpfad auseinanderfallen. Der frühere Durchlauf löste viele Bindungen auf,
verlor aber unter anderem stabile CommonJS-Zuweisungen und Fortsetzungen
von `import()`. Eine allgemeine Gleichsetzung von gleichnamigen Eigenschaften
würde Schreibzugriffe und Überschattungen ignorieren. Geprüft wurde, ob
gebundene Bezeichner mit verfolgten Wertpfaden zusätzliche Aufrufe liefern,
ohne konkurrierende Quellen zusammenzuziehen.

**Versuch.** Das Verfahren trennt lokale Bindungen anhand des TypeCheckers.
Es verfolgt begrenzte Wertpfade, destrukturierte Argumente, konstante
Schlüssel, veränderliche Referenzen und Überladungen. Eine Veränderung
über einen Alias oder die Weitergabe an fremden Code kann die Zuordnung
unsicher machen. Die Zuordnung zu einem Einstiegspunkt berücksichtigt
explizite npm-Aliase. Eine Bibliotheksversion wird daraus nicht abgeleitet.

**Fehlversuche.** Eine erste Regel für Objektweitergaben verlor einen
Aufruf in POS-16. Eine spätere Verschärfung verlor zwei in POS-24 und
einen Namespace-Fall im Transfersatz. Ein nur lesender Ausdruck mit
`Boolean` führte bei PostCSS zu einer weiteren Enthaltung. Die neue Regel
unterscheidet den unmittelbar weitergegebenen Modul-Namespace, verschachtelte
veränderliche Werte und wenige unüberschattete, rein lesende Prüfungen.
Veränderte globale Funktionen, Proxies und nicht beobachtete Schreiber
bleiben offen.

**Messung.** Von 53 erwarteten Positionen in 24 Programmen findet C nun 51
und D 53. Beide melden in diesem Satz keine zusätzliche Position. In v1
waren es bei C 50. Ein Unterschied bleibt bei C durch die Betrachtung der
Exportmenge verdeckt. Für den Vergleich zählt die genaue Kombination aus
Datei, UTF-16-Position, Paket und Symbol. Siehe
[Einzelstellen](../results/v3/locations.json).

## R2 und R3 · Abbildung von Frameworks und Ungewissheit

**Fragestellung.** Sind Bindungen in der Template-Sprache und im Skript auf
dieselbe Art belegbar? Wird eine mehrdeutige Weitergabe als solche sichtbar?
Die Alternative einer textuellen Gleichsetzung kann bei Schleifen, lokalen
Funktionsparametern und Komponenten zu einer falschen Zuordnung führen.

Der Versuch verwendet getrennte Projektionen mit einem gemeinsamen
Positionsmodell. Die Vue-Projektion berücksichtigt lokale Überschattungen,
Rückgaben und Zeichenreferenzen. Die Svelte-Projektion trennt Skript und
einfache Verzweigungen. Komplexe lokale Gültigkeitsbereiche können zum
Auslassen der Template-Beobachtungen mit Diagnose führen. Nuxt-Namen ohne
auflösbaren lokalen Ursprung bleiben unsicher. Ein synthetischer JSX-Endtag
ist kein weiterer Aufruf.

| Satz        | Anzahl | D bestätigt / positive Vorgaben | D erkannte unbestimmbare Fälle | D zusätzliche Aufrufe | D und E gleich |
| ----------- | -----: | ------------------------------: | -----------------------------: | --------------------: | -------------: |
| Entwicklung |    384 |                       192 / 192 |                        96 / 96 |                     0 |            384 |
| Regression  |    384 |                       192 / 192 |                        96 / 96 |                     0 |            384 |
| Validierung |    384 |                       192 / 192 |                        96 / 96 |                     0 |            384 |
| Belastung   |     32 |                         16 / 16 |                          6 / 6 |                     0 |             32 |
| Transfer    |     16 |                           5 / 8 |                          4 / 4 |                     0 |             16 |

Die 1.152 generierten Eingaben teilen sich 24 Ausdrucksfamilien. Die
historischen Sollwerte wurden beibehalten. Im Regressionssatz unterscheiden
sich 48 Zeilen, unter anderem aufgrund konstanter Schlüssel. C bestätigt
dort 80 statt 40 positiver Fälle. Die Klassenergebnisse von D bleiben
gleich. Die Auswertung des bekannten Belastungssatzes enthält eine
Enthaltung auf einer negativen Vorgabe. C erkennt dort nach wie vor
15 von 16 positiven und 3 von 6 unbestimmbaren Fällen.

| Verfahren im Transfersatz      |  TP |  FP |  FN | erkannte unbestimmbare Fälle |
| ------------------------------ | --: | --: | --: | ---------------------------: |
| A · Text                       |   3 |   1 |   5 |                        0 / 4 |
| B · Syntax                     |   0 |   1 |   8 |                        1 / 4 |
| C · Inventar                   |   2 |   0 |   6 |                        3 / 4 |
| D · Wertpfade und Projektionen |   5 |   0 |   3 |                        4 / 4 |
| E · Inkrementell               |   5 |   0 |   3 |                        4 / 4 |

In der zweiten Messreihe bestätigte D drei der acht positiven Transferfälle.
Die Fortsetzung eines dynamischen Imports und die Svelte-Verzweigung sind
nun bestätigt. Der überladene Callback wechselt von einer fehlenden
Beobachtung zu einem wahrscheinlichen Kandidaten. Drei der acht positiven
Fälle bleiben `PROBABLE` und zählen nach der vorab verwendeten strengen
Regel als verfehlt. Bei einem virtuellen Modul ändert sich die Begründung.
Die [Transferdaten](../results/v3/transfer.json) enthalten die Verteilung
der Sollwerte je Kategorie. Drei positive Vorgaben bei drei wahrscheinlichen
Kandidaten erlauben keine Schätzung einer verlässlichen Wahrscheinlichkeit.

## R4 · API-Änderungen und betroffene Konsumenten

**Technische Ungewissheit.** Zwei gleich gedruckte Signaturen können auf
verschiedene Definitionen verweisen. Umgekehrt müssen die Bezeichner eines
gebundenen Typparameters nicht gleich heißen. Getrennt geprüft werden der
strukturelle Unterschied, eine erkennbare Verwendung und eine konkrete
Fehlermeldung des Compilers.

1. Bei 36 [Deklarationspaaren](../benchmarks/v3/surfaces.json) wird die
   sortierte Menge der Änderungscodes einschließlich ihrer Vielfachheiten
   verglichen. Die Referenz trifft 14 Paare exakt. Eine Zwischenfassung
   traf 18. Die überarbeitete Fassung trifft 36. Unter den Kontrollen sind
   der explizite Empfänger, der Wertverlust bei Typ-Exporten, generische
   Umbenennungen und CommonJS.
2. Bei 36 weiteren [Paaren mit lokalen Typen](../benchmarks/v3/local-types.json)
   muss zusätzlich das betroffene Exportsymbol stimmen. Im ersten Versuch
   traf die damalige Fassung 10 Paare, ebenso die historische Referenz. Die
   überarbeitete Fassung trifft 36. Der TypeChecker trennt Typreferenzen
   von gleichnamigen Eigenschaften und Typparametern. Über einen rückwärts
   durchlaufenen Graphen werden Änderungen an benannten Typen weitergegeben.
   Zyklen terminieren durch einmalige Aufnahme. Pro direkter Referenz wird
   ein nächster Änderungsbeleg aufgenommen. Weitere Ursachen können fehlen.
3. Der [Konsumentenversuch](../results/v3/consumers.json) vergleicht den
   Prüfbedarf mit einer getrennten Typprüfung. Alle 46 Konsumenten sind vor
   dem Wechsel fehlerfrei. Danach beanstandet TypeScript 25. Die vorab
   festgelegten Erwartungen stimmen in allen 46 Fällen mit der Typprüfung
   überein. Gezählt wird ein Programm mit mindestens einem Prüfauftrag,
   unabhängig von der Anzahl betroffener Aufrufstellen.

| Kombination                         | Konsumenten | Mit Prüfauftrag, Referenz | Mit Prüfauftrag, erster Lauf | Mit Prüfauftrag, überarbeitet |
| ----------------------------------- | ----------: | ------------------------: | ---------------------------: | ----------------------------: |
| Mit Compilerfehler nach dem Wechsel |          25 |                        18 |                           25 |                            25 |
| Weiterhin fehlerfrei                |          21 |                        15 |                           15 |                            14 |

Fünf der sieben zuvor nicht signalisierten Fehler betreffen indirekte Typen,
die anderen den Verlust eines Wertes und eine CommonJS-Zuweisung. Nach
der [Erstmessung](../results/v3/initial-consumers.json) blieb der Prüfauftrag
für eine nachweislich ausschließlich als Typ importierte Klasse bei reinem
Verlust ihres Laufzeitwerts als Information sichtbar. Fehlende Auflösung oder
zusätzliche Wertverwendungen führen weiterhin zur Prüfung. Die 14 übrigen
Hinweise bei fehlerfreien Konsumenten betreffen unter anderem ein ignoriertes
Ergebnis, breiter erlaubte Argumente und ungenutzte Klassenmethoden.
Ein Prüfauftrag ist keine Vorhersage eines Compilerfehlers. Ein fehlerfreies
Programm kann sich zur Laufzeit anders verhalten. Externe Typmodule,
Namensräume, bedingte Typen und die semantische Äquivalenz unterschiedlicher
Deklarationen bedürfen weiterer Untersuchung.

## R5 · Gleichheit nach Änderungen

**Fragestellung.** Können unberührte Teile eines Projekts wiederverwendet
werden, wenn sich die Auflösung durch eine neue Datei, einen gelöschten
Index oder eine Aliasregel ändert? Der einfache Vergleich von Importtext
und Dateipräfix reichte nicht aus. Die Referenz wich bei 1.123 von
3.893 Schritten ab. Eine erste Korrektur mit einem eigenen Dateinamenindex
ließ 125 Unterschiede übrig. Erst die gemeinsame Modulauflösung über die
Compiler-API, die erneute Bestimmung der Gruppen und die Zusammenführung der
Deklarationsabdeckung beseitigten diese Unterschiede im Versuch.

Verglichen wird der vollständige Bericht einschließlich
Diagnosen, Reihenfolge und Abdeckungszeilen. Die Referenz hat einen eigenen
vollständigen Kontrolllauf. Ein wiederverwendeter Schritt enthält mindestens
eine als wiederverwendet gemeldete Datei. Eine solche Datei kann auch ein
Manifest sein. Ein Schritt entspricht weder einem unabhängigen Programm
noch zwingend einer tatsächlichen Änderung.

| Gruppe                           | Schritte | Gleiche Berichte, Referenz | Gleiche Berichte, überarbeitet | Davon mit Wiederverwendung |
| -------------------------------- | -------: | -------------------------: | -----------------------------: | -------------------------: |
| Dateiendungen und Substitutionen |    2.397 |                      2.245 |                          2.397 |                      2.071 |
| Lademechanismen                  |       96 |                         74 |                             96 |                         20 |
| Erste Editierfolgen              |    1.400 |                        451 |                          1.400 |                      1.346 |
| Weitere gemischte Folgen         |   24.000 |             nicht gemessen |                         24.000 |                      9.587 |
| Manifestvarianten                |    9.600 |             nicht gemessen |                          9.600 |                      7.770 |

Der [erweiterte Lauf](../results/v3/extended.json) enthält den
[Grundlauf](../results/v3/edits.json). Er umfasst insgesamt 37.493 Schritte,
davon 20.794 mit gemeldeter Wiederverwendung. Die 24.000 zusätzlichen
Schritte verwenden 24 feste Startwerte. Die Manifestprüfung variiert
15 Manifestformen, 16 Modulpfade, fünf Importformen und acht Zustände.
Bei Konfigurationen, schwierig eingrenzbaren Lademechanismen, Framework-
Dateien und Deklarationen kann weiterhin das gesamte Projekt neu berechnet
werden. Beide Verfahren können denselben fachlichen Fehler machen.

### Laufzeit und Speicher

Die [Zeitmessung](../results/v3/profiles.json) verwendet vier Prozesspaare
mit wechselnder Reihenfolge. Je Prozess gehen zwei Aufwärmdurchläufe den
fünf gewerteten Ausführungen voraus. Die Tabelle nennt Mediane aus 20
Beobachtungen je Variante auf einem Apple M4 Pro. Eine Millisekunde ist
die Einheit der ersten zwei Messspalten. Die letzten zwei Spalten zeigen
die unmittelbar danach abgelesene Heap-Belegung des jeweiligen Prozesses
in MiB. Jedes Szenario hat übereinstimmende Ergebnisprüfsummen. Bei der
Sitzung wird der fachliche Bericht verglichen. Die Liste intern neu
berechneter Dateien darf unterschiedlich sein.

| Szenario       | ms Referenz | ms aktuell | Heap Referenz | Heap aktuell |
| -------------- | ----------: | ---------: | ------------: | -----------: |
| typescript-301 |       34,83 |      25,65 |        151,42 |       140,23 |
| vue-120        |       17,03 |       7,38 |        147,24 |       149,28 |
| workspace-32   |      161,86 |      53,06 |        146,11 |       153,99 |
| configured-64  |      471,51 |      45,99 |        124,88 |       166,18 |
| graph-1201     |       40,67 |       1,96 |        131,68 |       171,05 |
| evidence-1000  |       13,05 |       2,67 |        128,42 |       156,20 |
| surface-1000   |        3,31 |       3,37 |        134,37 |       162,74 |
| review-1000    |       26,65 |       0,71 |        133,91 |       164,30 |
| cold-500       |      202,37 |      34,16 |        124,22 |       166,76 |
| edit-500       |        8,81 |       2,80 |        124,79 |       169,74 |
| unchanged-500  |        6,75 |       1,15 |        122,28 |       152,14 |
| full-500       |       58,06 |      31,09 |        146,16 |       160,17 |
| import-500     |       32,00 |      20,30 |        141,14 |       176,23 |
| stats-500      |       29,65 |      19,84 |        146,54 |       162,48 |

Die ersten zwölf [Vorversuche](../results/v3/preflight-profiles.json)
enthielten keine getrennte Konfigurations- und Deklarationslast. Im ersten
[Vergleich mit 14 Szenarien](../results/v3/pre-optimization-profiles.json)
stieg der Median bei 1.000 entfernten Exporten von 3,29 auf 3,73 ms. Daraufhin
entfiel bei einseitigen Exporten das Erzeugen struktureller Vergleichsschlüssel.
Im Wiederholungslauf blieben 3,31 gegenüber 3,37 ms. Ein Vorteil in diesem
Szenario ist nicht nachgewiesen. Die Zuordnung bereits bekannter Änderungen
zu 1.000 Symbolen wurde separat gemessen. Sie nutzt einen einmal aufgebauten
Index. Beim Konfigurationsversuch werden 64 Pakete mit jeweils 20 Konsumenten
und einer lokalen Weiterleitung verarbeitet.

Nach der Korrektur der konkurrierenden Datenbankinitialisierung wurde die
[Zeitmessung wiederholt](../results/v3/profiles-after-migration.json).
Die Ein- und Ausgabeprüfsummen blieben für alle 14 Szenarien gleich.
Die Methodenprüfsumme änderte sich, weil sie das Datenbankpaket umfasst.
Für 64 Paketkonfigurationen lagen die Mediane bei 486,48 und 47,10 ms,
für die Einzeländerung bei 9,82 und 2,83 ms und für die Entfernung von
1.000 Exporten bei 3,37 und 3,43 ms. Die beiden Datenbankszenarien
messen Import und Statistik auf einer bereits geöffneten Datenbank.
Der Versuch misst daher keine Geschwindigkeitsänderung der Initialisierung.

Die Heap-Stichproben hängen auch von den früheren Szenarien und dem
Zeitpunkt der Speicherbereinigung ab. Deshalb folgt die gesonderte
[Speicherkontrolle](../results/v3/memory.json) mit sechs Paaren frischer
Prozesse je Szenario. Die Tabelle zeigt Mediane der RSS-Prozessmaxima
und der Differenzen der Heap-Belegung nach angeforderter Speicherbereinigung
gegenüber dem Ausgangswert, jeweils in MiB. Es handelt sich um 48 Prozesse.

| Szenario | RSS Referenz | RSS aktuell | Heap-Differenz Referenz | Heap-Differenz aktuell |
| -------- | -----------: | ----------: | ----------------------: | ---------------------: |
| full     |       279,45 |      234,02 |                    5,02 |                   4,64 |
| session  |       425,97 |      287,79 |                    8,98 |                   7,48 |
| configs  |       252,70 |      217,64 |                   14,26 |                   4,91 |
| surface  |       211,35 |      208,93 |                    3,07 |                   3,23 |

Die Hypothese kleinerer Prozessspitzen für 1.000 unabhängige Dateien und
für die Folge von 50 Änderungen wird in dieser Messung gestützt. Bei 2.000
verglichenen Exporten ist die zusätzliche Heap-Belegung nach der Bereinigung
etwas höher. Ein geringerer Speicherbedarf für beliebige Eingaben folgt
daraus nicht. Der Versuchsaufbau misst weder alle temporären Allokationen
noch einen langfristigen Betrieb. Einzelwerte und Eingabeprüfsummen stehen
in den verlinkten Dateien. Die Messung erlaubt keine gesicherten Aussagen
über Geschwindigkeiten auf anderen Rechnern.

## R6 · Zusätzliche Quellpositionen

Die [erste neue Stichprobe](../benchmarks/v3/source-points.json)
umfasst 42 einzelne Stellen in 20 Dateien aus neun Quellpaketen. Die
[Erstmessung](../results/v3/initial-source-points.json) stimmt mit der
historischen Referenz überein. C, D und E bestätigten 22 von 30 Aufrufen
und vier von zwölf Nichtaufrufen. Alle 16 unbestimmten Stellen stammen aus
PostCSS. Stabile CommonJS-Bindungen mit `let` waren nicht als solche erkannt
worden. Nach Einsicht in diese Beispiele erreichten D und E 30 Aufrufe
und zwölf ausdrücklich beobachtete Nichtaufrufe. C blieb unverändert.
Dieser [Nachversuch](../results/v3/source-points.json) misst eine Korrektur
an bereits gesehenen Beispielen.

Die [zweite Stichprobe](../benchmarks/v3/holdout.json) enthält 66 Positionen
in 15 Dateien aus zehn weiteren Quellpaketen. Die Versionen der betrachteten
Dateien sind über Lockfile und Prüfsumme festgelegt. Die manuell nach
Importform gewählten Quellpakete überschneiden sich nicht mit den vorigen
Quellpaketen. Gemeinsame Abhängigkeiten sind möglich. Bereits bei der
[Erstmessung](../results/v3/initial-holdout.json) bestätigten alle
Verfahren C, D und E in beiden Fassungen 38 Aufrufe und 28 explizite
Nichtaufrufe. Es gab keinen falsch positiven Aufruf. Der
[Wiederholungslauf](../results/v3/holdout.json) bestätigt diese Entscheidungen.
Ein Vorteil der neuen Methode ist an dieser Stichprobe nicht erkennbar.

Die gezielte Auswahl ist keine Vollerhebung. Eine unabhängige Zweitannotation
und ein gemeinsames Vergleichsprotokoll mit Jelly und Vue Language Tools
stehen weiterhin aus. Die früher formulierten Zielwerte zu Recall,
Ungewissheit und Genauigkeit der Positionen sind keine Produktgarantien.

## Abgrenzung und Wiederholung

Die statische Zuordnung, die Hypothesen und die Gegenversuche bilden den
experimentellen Teil. Das Aufräumen von Code, die CLI-Ausgabe, der
Datenbankimport, die Optimierung von Dateilisten, das Verpacken, die
Dokumentation und übliche Regressionstests sind getrennte Entwicklungsarbeit.
Aus den Versuchen ergibt sich weder eine rechtliche Förderbewertung noch ein
Nachweis weltweiter Neuartigkeit. Es wurden keine Zeiten eingetragen.

Siehe [Messdateien und Befehle](../results/v3/README.md) für die vollständige
Wiederholung, die Zwischenstände und die Trennung von deterministischen
Entscheidungen und Messwerten.
