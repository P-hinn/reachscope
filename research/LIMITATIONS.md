# Grenzen der Aussagekraft

1. Der Hauptsatz variiert gezielt die Syntax. In 145 von 158 Fällen ist dasselbe
   Paket-Symbol-Paar das Ziel. Fälle mit gemeinsamem Grundmuster sind abhängig.
   Es gibt keine zufällige Stichprobe realer Projekte und keine unabhängige
   Zweitannotation. Der Belastungssatz wurde ebenfalls im Projekt entworfen.
2. Nachmessungen nutzen Fälle, deren Fehler bereits zur Anpassung des Verfahrens
   herangezogen wurden. Sie belegen Regressionseigenschaften. Sie liefern keine
   unverzerrte Schätzung künftiger Trefferquoten. Die ursprünglichen Befunde
   bleiben erhalten. Die Untersuchung umfasst keine Aussagen zur Ausnutzbarkeit.
3. Die Auswertung zählt pro Fall das Vorhandensein mindestens einer passenden
   Aufrufstelle. Weitere falsche Stellen im gleichen positiven Fall können verdeckt
   bleiben. Die genaue Position wird separat in Regressionstests und im Ergänzungsversuch F5 mit 24 weiteren, ebenfalls selbst erstellten Projekten geprüft. Die Gruppen sind zu klein für einen zuverlässigen Frameworkvergleich.
4. Negative Enthaltungen gehen weder in TP noch in FP ein. Fälle mit Sollwert
   UNKNOWN haben eine eigene Auswertung. Ein Verfahren mit vielen Enthaltungen
   kann bei Precision gut abschneiden. Fehlende statische Evidenz bleibt unsicher.
5. Die Projektion lädt keine fremden Typbibliotheken, Installationen oder Plugins.
   Komplexe Modulauflösung, generierter Code, Proxies, Rückrufketten, bedingte
   Zuweisungen und dynamische Registrierung sind nur teilweise oder gar nicht
   abgedeckt. Lokale Wertpfade sind heuristisch und nicht allgemein sound.
6. Ein Paketname und eine Zeichenfolge für eine Funktion reichen für einen
   Identitätsnachweis über Versionen und Unterpfade hinweg nicht aus. Fehlende
   Listen, uneindeutige Lizenzen und Konflikte erfordern eine manuelle Prüfung.
7. Die Ressourcenmessung umfasst geladene Bibliotheken und Stichproben des
   gesamten Prozesses. Kurzzeitige Spitzen zwischen Messpunkten können fehlen.
   Einzelne winzige Programme sagen wenig über große Monorepos aus.
8. Der Laufzeitversuch verwendet feste harmlose Funktionen. Instrumentierung und
   einzelne Durchläufe können die allgemeine Pfadabdeckung nicht nachweisen.

Als nächster unabhängiger Versuch eignen sich vorab ausgewählte, zur Nutzung
freigegebene Projekte, doppelt annotierte Aufrufstellen, eine eingefrorene
Analyserversion und eine getrennte Auswertung nach Framework und Paket.

## Grenzen der zweiten Methodenreihe

Die Varianten teilen Herkunftsmuster und Syntax. Ein Anstieg auf bekannten
Aufgaben nach Fehleranalyse ist kein unabhängiger Erfolg. Bei 16 zusätzlichen
Fällen blieben fünf positive Aufrufe unbestätigt. Der externe Versuch deckt
einzelne Stellen ab. Die inkrementelle Gleichheit ist auf die gemessenen
Änderungsfolgen beschränkt. [Details](experiments/04-semantik.md).

## Grenzen der dritten Reihe

Die 42 zuerst ausgewählten Fremdquellenpositionen wurden für die
Weiterentwicklung eingesehen. Der zweite Satz mit 66 Positionen ist
nach Quellpaket getrennt, aber ebenfalls durch dieselbe Instanz ausgewählt
und markiert. Es fehlt eine unabhängige Annotation vollständiger Projekte.
Die Vergleichsdaten der Typprüfung verwenden denselben TypeScript-Parser
und eine festgelegte Konfiguration. Die synthetischen Konsumenten enthalten
gezielt paarige Gegenbeispiele. Ein Prüfauftrag kann trotz fehlerfreier
Typprüfung sinnvoll sein.

Bei veränderlichen Werten, komplexen Schließungen, lokalen
Framework-Gültigkeitsbereichen oder dynamischen Modulladern können weiterhin
falsche und fehlende Beobachtungen entstehen. Übereinstimmung mit einem
vollständigen Lauf erkennt keine gemeinsamen Fehler. Die 37.493 Schritte
enthalten wiederholte Eingaben und vollständige Neuberechnungen. Zeit- und
Speicherwerte gelten nur für die dokumentierten Prozesse. Siehe
[Gegenprüfung](experiments/05-gegenpruefung.md).
