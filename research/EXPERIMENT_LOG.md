# Experimentprotokoll

Die ersten Läufe fanden am 26.12.2026 lokal unter Node 26.15.1 auf
macOS arm64 statt. Spätere Reihen sind gesondert datiert. Konfiguration, Korpus und Einzelentscheidungen sind versioniert.
Die Zeitvorlage bleibt leer. Routinearbeiten stehen im englischen Entwicklungslog.

## F1 · Datenqualität

Vier bewusst gewählte Meldungen lieferten 13 Paketpaare ohne unterstützte
Funktionslisten. Der [Datenversuch](experiments/01-daten.md) enthält den
Hashwert, die Konfliktprüfung und die Abgrenzung der Stichprobe.

## F2 · Hauptsatz

1. Vor dem Lauf wurden 158 verschiedene Dateikarten mit Sollwerten fixiert.
   SHA-256 der kanonischen Eingaben ist
   `a9215b673c5fa61070ee252eb1749d83caa5101f7648daccea5d69b92b814077`.
2. Die [Erstmessung](results/v1/baseline.json) verfehlte im semantischen Verfahren
   TS-047 und TS-048. VUE-029 blieb unbestimmt. DYN-010 bis DYN-012 wurden
   fälschlich als fehlender statischer Treffer eingestuft.
3. Neue Regressionstests reproduzierten die Lücken. Ein pauschales Weiterreichen
   der Objektidentität wurde verworfen, weil Überschreibungen und Weitergabe
   die Aussage entwerten. Ergänzt wurden konservative lokale Wertpfade und
   Enthaltungen für unsichere Rückgaben und Elemente.
4. Die [Nachmessung](results/v1/predictions.json) veränderte keine Eingabelabels.
   VUE-029 blieb eine Enthaltung. Die Nachmessung ist ein Entwicklungsbefund am
   bekannten Korpus. Sie besitzt keine unabhängige Testfunktion.

## F2 · Getrennter Belastungssatz

Nach der ersten Überarbeitung wurden 32 weitere Fälle angelegt und vor deren
Auswertung festgeschrieben. Kanonischer Hashwert
`1216e59eaa0630b61fc07410870262c60b505680bbb7ea74902333527d34c609`.
Die [erste Messung](results/v1/challenge-initial.json) ergab 9 verpasste
Aufrufe und 2 erkannte Unbestimmtheiten bei 6 entsprechenden Fällen.
Diese Gruppe wurde absichtlich auf schwierige Konstrukte zugeschnitten.

Die Untersuchung der Fehler führte zu zusätzlicher Behandlung von Tupeln,
Destrukturierung, eingeschränkten konstanten Ausdrücken und verschachtelten
Wertpfaden. Gegenproben betreffen lokales Überschreiben von Object.freeze,
Objektmutation und zyklische Bezeichner. Die
[Nachmessung](results/v1/challenge.json) verfehlt EXT-015, enthält sich bei
EXT-017 und erkennt die Unbestimmtheit von EXT-028, EXT-030 und EXT-032 nicht.
Die reproduzierbaren Schalter sind `benchmark --baseline` und
`benchmark --challenge --baseline`. Sie reproduzieren die aufgezeichneten
Vorhersagen. Sie sind keine vollständigen historischen Git-Checkouts.

## F3 · Template-Kontrolle

Bei den 20 nur im Template enthaltenen positiven Fällen wurde C einmal
einschließlich der Template-Projektion und einmal auf den extrahierten Skripten
ausgeführt. Die Kontrolle übersieht alle 20 Aufrufe. Mit Template-Projektion
sind alle erfasst. Diese Gruppe enthält keine negativen Fälle und eignet sich
allein nicht zur Bewertung der Fehlalarmrate.

## F4 · Laufzeitkontrolle und Wiederholung

Sieben feste, harmlose Kontrollprogramme wurden statisch erfasst und danach
über explizite Imports der Testinfrastruktur einmal mit festgelegten Eingaben
ausgeführt. Die [Ereignisse](results/v1/runtime.json) zeigen beide Richtungen
einer Abweichung. Für die stabilen Ergebnisse erfolgte je eine direkte
Wiederholung. In fünf gesonderten Prozessen pro Verfahren wurde zusätzlich der
Vorhersagevektor mit den gespeicherten Werten verglichen. Alle Vergleiche
stimmten überein. [Rohmessungen](results/v1/profiles.json) werden separat geführt.

## F5 · Positionsgenaue Prüfung

Nach den beiden Vergleichssätzen wurden in getrennten technischen Gegenproben
falsch zugeschriebene Aufrufe über reine Typweiterleitungen und unaufgelöste
Import-Promises korrigiert. Alle fünf bisherigen deterministischen Dateien
blieben bei Wiederholung bytegleich. Die Gegenproben zählen zur Entwicklung.

Danach wurden das [Prüfprotokoll](experiments/03-positionsprotokoll.md)
und 24 [Dateikarten mit Sollpositionen](benchmarks/locations-v1.json)
vor der ersten Positionsmessung erstellt. Die unveränderte Eingabedatei hat
SHA-256 `aa7cf41202a60b6657dd1066cba3d73c0be8d5c0e2686a9c7c9799d4ca413cb8`.
Der Fingerabdruck der verwendeten Analyzerquellen ist
`166590ed5132bba08a6152567c37e80ff4e2adda07363b0cbb1d7ee236f7b925`.
Zwei Berechnungen stimmten überein. Das [Ergebnis](results/v1/locations.json)
hat SHA-256 `e06dd7f33d1c222146141df271d8a4d4d5d96a5960d74fc83b4aae988ca71a31`.

- POS-15. Beim zusammengesetzten Schlüssel aus einer Konstanten und einem
  Literal blieb die zweite Stelle in Zeile 2, Spalte 65 unbekannt.
- POS-16. Die verschachtelte Destrukturierung führte in Zeile 2, Spalte 45 zu
  einer Auslassung ohne Enthaltung. Der direkte Aufruf blieb erkennbar.
- POS-17. Wegen eines Spread-Ausdrucks wurde auch der anschließende explizite
  Eintrag in Zeile 2, Spalte 70 als unsicher behandelt.

Das Verfahren blieb für diesen Versuch unverändert. Die Nachprüfung der
Ressourcen verwendet den abschließenden Workspace-Lockfile-Stand. Die
frühere Messung wird gesondert aufbewahrt. Alle 15 frischen Prozesse
lieferten die für den Hauptsatz archivierten Vorhersagevektoren.

## 27.12.2026 · R1–R6

V1 auf 840b3c0 reproduziert. [Erster Lauf](results/v2/initial) mit
unzureichender Erkennung dynamischer Unterpfade und Verlust zweier
Vue-Positionen. JS-Variablen mit require wurden zunächst nur als unsicher
erkannt. Der erste Test des Paketladers suchte fälschlich im Quellverzeichnis
nach den gebauten Daten. Pakettest auf den gebauten Einstieg umgestellt.
[Revision](results/v2/revised) gegen unveränderte Sollwerte geprüft,
[spätere Transferproben](results/v2/revised/transfer.json) gesondert beurteilt.
Die fünf verfehlten positiven Transferfälle bleiben offen. Versuchsaufbau
und Einschränkungen stehen in [Protokoll 04](experiments/04-semantik.md).

## 27.12.2026 · Dritte Reihe

Die [Gegenprüfung](experiments/05-gegenpruefung.md) bestätigt die
früheren Archive mit der Referenz. Die neue Messung unterscheidet den
Grundlauf mit 3.893 Schritten und den erweiterten Vergleich mit 37.493
Schritten. Der erste eigene Dateinamenindex ließ 125 Abweichungen übrig.
Die gemeinsame Compilerauflösung beseitigte diese im untersuchten Satz.

Erste und zweite Quellstichprobe getrennt ausgewertet. Fehlgeschlagene
Zuordnungen bei PostCSS, die Verschlechterung bei POS-16 und POS-24,
fehlende indirekte Typänderungen und der Prüfauftrag bei reiner
Typverwendung sind im Bericht vermerkt. Die zusätzlichen
[Zeit- und Speicherdaten](results/v3/README.md) trennen Prozessspitzen
von Heap-Stichproben. Keine Änderung der früheren Messreihen oder der
manuellen Zeiterfassung.

## 28.12.2026 · Wiederholung nach der Datenbankkorrektur

Nach einer Änderung am Öffnen der Datenbank wurde die Messung der 14
Szenarien erneut ausgeführt und [getrennt abgelegt](results/v3/profiles-after-migration.json).
Alle Ergebnisprüfsummen und die Eingabeprüfsumme entsprachen dem vorherigen
Lauf. Der Versuchsaufbau erfasst keinen Wettlauf zwischen Schreibzugriffen.
Dieser wurde als gewöhnliche Softwareprüfung mit getrennten Verbindungen
untersucht. Bei den deterministischen Vorhersagen blieb die Analysemethode
unverändert.

## 28.12.2026 · Kompatibilitätsprüfung

Ein Vergleich der erzeugten TypeScript-Deklarationen zeigte eine
Inkompatibilität für bisher vollständige Fallunterscheidungen. Der
Zwei-Argumente-Aufruf behält nun die frühere Codemenge. Die Versuche mit
getrennten Wertänderungen wählen diese Darstellung explizit. Bei der
[Wiederholung als Revision 3.1](results/v3.1/README.md) wichen alle 16
Methodenfelder vom vorherigen Lauf ab. Keine der Vorhersagen änderte sich.
Die Wiederholung an denselben Daten ist keine unabhängige Bestätigung.
