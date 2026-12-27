# Methodik

## Vorab festgelegtes Protokoll

Die Zielgröße pro Fall ist ein syntaktisch vorhandener Aufruf des abgefragten
Bibliothekssymbols im angegebenen Quelltext. Auch ein unerreichbarer Zweig kann
einen solchen Aufruf enthalten. Ein bloßer Import, Funktionswert oder Typ zählt
nicht. Die manuell begründete Erwartung ist positiv, negativ oder unbestimmt.
Die Verfahren erhalten ausschließlich die Eingabe und das Abfrageziel.

A sucht Textmuster, B verarbeitet die Syntax ohne TypeChecker, C löst Bindungen
semantisch auf. Alle Verfahren erhalten denselben Korpus. Auswertungen über
auflösbare Fälle zählen TP, FP, TN und FN. Eine Enthaltung bei einem positiven
Fall zählt als verpasster Treffer, eine bei einem negativen Fall wird separat
ausgewiesen. Unbestimmte Sollwerte fließen nur in die eigene Auswertung für
Unsicherheit und in den Gesamtanteil unbekannter Antworten ein.

Precision = TP / (TP + FP), Recall = TP / (TP + FN), F1 = 2 TP / (2 TP + FP + FN).
Ein Nenner von null ergibt keinen Schätzwert. Berichtet werden absolute Anzahlen,
Anteile, Eingabe-Hash und Verfahrensversionen. Zeit und Speicher hängen vom System
ab und werden getrennt erfasst. Wiederholungen vergleichen die stabilen Ausgaben.

Ein zusätzlicher Kontrollversuch darf nur die eigens dafür geschriebenen,
überprüften Testfunktionen ausführen. Die reguläre Analyse führt niemals
Projektcode aus. Ein einzelner Lauf beobachtet nur den gewählten Ausführungspfad.
Die Detailausgestaltung und Abweichungen werden im Experimentprotokoll festgehalten.

## Umsetzung und Messumgebung

A sucht die letzte Komponente des Exportnamens als Text vor einer öffnenden
Klammer. Kommentare und Zeichenketten bleiben sichtbar. B verwendet einen
dateilokalen Importindex und syntaktische Aufrufziele. Es gibt keine Bindungskette
zwischen Dateien und keine Prüfung von Verschattung. B und C teilen die
SFC-Projektion, damit deren Nutzen nicht mit der zusätzlichen Symbolauflösung
verwechselt wird. C verwendet das veröffentlichte Inventar. Mindestens ein exakt
passender statischer Aufruf ergibt CALL. Unklare Bindungen für das Paket oder
eine Diagnose ohne passenden Aufruf ergeben UNKNOWN. Sonst lautet der Messwert
NO_CALL im engen Sinn des Versuchs. Er ist keine Abwesenheitsaussage.

Die Vorhersagefunktionen bekommen Dateikarte und Ziel ohne Sollwert oder ID.
Status MATCH verlangt Gleichheit einschließlich UNKNOWN. Eine Enthaltung auf
einem entscheidbaren Fall heißt ABSTAINED. Die übrigen Abweichungen heißen
MISMATCH. Der Anteil unbekannter Antworten hat alle Fälle als Nenner. Die
Erkennungsquote für Unbestimmtheit hat nur Fälle mit Sollwert UNKNOWN als Nenner.

Das Profil erfasst nur den Hauptsatz. Fünf frische Node-Prozesse je Verfahren
laufen nacheinander in rotierender Reihenfolge mit vorangestellter Garbage
Collection. Die Summe der mit performance.now gemessenen Vorhersagezeiten
enthält den Aufbau der jeweiligen Analyse. Prozessstart, Dateiladen des Korpus,
Ressourcenabfrage und Export liegen außerhalb der Zeitmessung. Pro Eingabe werden
anschließend Heap und RSS des Prozesses erfasst. Gemeldet werden beobachtete
Maxima, Zunahmen gegenüber der ersten Probe und der Median über fünf Prozesse.
Alle Verfahren laden dasselbe Versuchsmodul. Das absolute Prozessmaximum ist
daher keine isolierte Speicherzuordnung zum jeweiligen Algorithmus.

Die [Reproduktionsanleitung](experiments/02-reproduktion.md) beschreibt die
Befehle und die Trennung von deterministischen Ergebnissen und Ressourcen.

## Ergänzende Positionsprüfung

Der später festgelegte [Versuch F5](experiments/03-positionsprotokoll.md)
prüft alle markierten Aufrufstellen in einer separaten Stichprobe. Das
Auswertungsprogramm bestimmt die Sollpositionen direkt aus der markierten
Zeichenfolge. Es verwendet dafür keine Hilfsfunktion des Analyzers.
Der Fingerabdruck der Quelltexte umfasst die TypeScript-Dateien der
Verzeichnisse core, shared, typescript-analyzer und vue-analyzer in dieser
Reihenfolge. Pro Verzeichnis werden die Dateinamen aufsteigend geordnet.
Eingabe für SHA-256 sind jeweils Paketname, Schrägstrich, Dateiname,
Nullbyte, Dateiinhalt und Nullbyte. Der Quellstand und die Version der
Messmethode sind gemeinsam zu betrachten.

## Zweite Methodenreihe

Für A bis E gelten die getrennten Datensätze, Regeln für Enthaltungen,
Positionsmarker und Änderungsfolgen aus [Versuch 04](experiments/04-semantik.md).
Die nach Einsicht überarbeiteten Validierungsfamilien sind keine unabhängige
Stichprobe mehr. Der spätere Transferblock wird gesondert ausgewiesen.
