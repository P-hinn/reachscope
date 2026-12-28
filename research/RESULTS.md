# Messergebnisse

## Befund am 26.12.2026

Der Hauptsatz enthält 96 positive, 44 negative und 18 unbestimmte Fälle. Der
zusätzliche Belastungssatz enthält 16 positive, 10 negative und 6 unbestimmte
Fälle. Beide Sätze sind synthetisch und wurden nach der Erstmessung zur
Weiterentwicklung genutzt. Prozentwerte sind gerundet.

| Satz und Verfahren              |  TP |  FP |  FN |  TN | Precision |  Recall |      F1 | UNKNOWN gesamt |
| ------------------------------- | --: | --: | --: | --: | --------: | ------: | ------: | -------------: |
| Hauptsatz A, Text               |  57 |  25 |  39 |  19 |   69,51 % | 59,38 % | 64,04 % |          0/158 |
| Hauptsatz B, Syntax             |  59 |  10 |  37 |  34 |   85,51 % | 61,46 % | 71,52 % |          5/158 |
| Hauptsatz C, zuerst             |  94 |   0 |   2 |  43 |     100 % | 97,92 % | 98,95 % |         16/158 |
| Hauptsatz C, nach Überarbeitung |  96 |   0 |   0 |  43 |     100 % |   100 % |   100 % |         19/158 |
| Belastung A, Text               |   3 |   5 |  13 |   5 |   37,50 % | 18,75 % | 25,00 % |           0/32 |
| Belastung B, Syntax             |   2 |   3 |  14 |   7 |   40,00 % | 12,50 % | 19,05 % |           1/32 |
| Belastung C, zuerst             |   7 |   0 |   9 |   9 |     100 % | 43,75 % | 60,87 % |           5/32 |
| Belastung C, nach Überarbeitung |  15 |   0 |   1 |   9 |     100 % | 93,75 % | 96,77 % |           4/32 |

Bei C fehlt in jeder Zeile eine negative Enthaltung in der Summe TP + FP + FN + TN
gegenüber der Zahl auflösbarer Fälle. Eine Enthaltung bei einem positiven Sollwert
zählt als FN. Ein hoher Precision-Wert ist folglich kein Maß für die Vollständigkeit
der Klassifikation. Beim Belastungssatz verfehlte die Erstmessung das vorläufige
Recall-Ziel klar. Die Nachmessungen erreichen beide vorläufigen Schwellen auf
diesen bekannten Eingaben. Eine unabhängige Validierung an realen Projekten steht aus.

## Hypothesen und Grenzen

- H1. Bei 13 mit Verschattung markierten Fällen des Hauptsatzes traten 10 FP
  für Text, 9 für Syntax und 0 für das semantische Verfahren auf.
- H2. Auf den 20 positiven Template-Fällen stieg der gemessene Recall
  gegenüber der Skriptkontrolle von 0/20 auf 20/20.
- H3. Als unbekannt erkannte C zunächst 15/18 und anschließend 18/18 tatsächlich
  unbestimmte Hauptfälle. Auf dem Belastungssatz waren es 2/6 und 3/6. Die
  transparente Klassifikation unauflösbarer Fälle bleibt ein offenes Ziel.
  Die Nützlichkeit für Menschen wurde nicht gemessen.
- H4. Vorhersagen und geordnete Berichte blieben bei den protokollierten
  Wiederholungen stabil. Systemübergreifende Identität ist noch zu prüfen.

## Kontrollprogramme

| Eingabe                                     | Statische Aufrufstellen | Beobachtete Aufrufe |
| ------------------------------------------- | ----------------------: | ------------------: |
| Nur Deklaration                             |                       0 |                   0 |
| Ungenutzter Import                          |                       0 |                   0 |
| Rückgabe als Funktionswert                  |                       0 |                   0 |
| Unerreichbarer Zweig                        |                       1 |                   0 |
| Direkter Aufruf                             |                       1 |                   1 |
| Übergabe an Array.map                       |                       0 |                   2 |
| Berechneter Zugriff mit gewähltem Schlüssel |                       0 |                   1 |

Das Ereignisprotokoll gilt nur für die gewählten Eingaben. Rohdaten, Ressourcen
und Prüfsummen sind im [Experimentprotokoll](EXPERIMENT_LOG.md) verlinkt.
Die [Grenzen](LIMITATIONS.md) sind für die Interpretation wesentlich.

## Genaue Aufrufstellen im Ergänzungssatz

Der zusätzliche [Positionsversuch](experiments/03-positionsprotokoll.md) prüft
ausschließlich das semantische Verfahren. Ein Treffer verlangt eine exakte
Übereinstimmung von Paket, Export, Pfad, Zeile und Spalte. Die Bezugsgröße
unterscheidet sich damit vom Hauptversuch.

| Gruppe                | Erwartete Stellen | Treffer | Zusätzliche Stellen | Vollständige Projekte | Gleiche Exportmenge |
| --------------------- | ----------------: | ------: | ------------------: | --------------------: | ------------------: |
| Direkt                |                15 |      15 |                   0 |                   6/6 |                 6/6 |
| Modulgrenzen          |                14 |      14 |                   0 |                   6/6 |                 6/6 |
| Lokale Wertweitergabe |                10 |       7 |                   0 |                   3/6 |                 5/6 |
| Vue                   |                14 |      14 |                   0 |                   6/6 |                 6/6 |
| Gesamt                |                53 |      50 |                   0 |                 21/24 |               23/24 |

Die [Einzelbeobachtungen](results/v1/locations.json) ergeben 100 % Precision,
94,34 % Recall und 97,09 % F1. Bei POS-15 und POS-16 verdeckt die reine
Präsenzprüfung je eine ausgelassene weitere Aufrufstelle. Das stützt die
vorab formulierte Vermutung für diese 24 Programme. Bei POS-17 fehlte ein
ganzes Paket-Export-Paar. In zwei der drei Fälle lag eine Enthaltung vor.
Die geringe Zahl an Beispielen pro Gruppe erlaubt keine Verallgemeinerung.

## Ressourcen des Hauptsatzes

Die [Messreihe](results/v1/profiles.json) vom 26.12.2026 um 17:04 UTC umfasst
fünf frische Prozesse pro Verfahren unter Node 26.15.1 auf einem Apple M4 Pro
mit macOS arm64. Die Zeiten sind Summen für je 158 Vorhersagen. Angegeben
sind der Median und die beobachtete Spannweite. Bei Heap und RSS steht
jeweils der Median der fünf aus Stichproben bestimmten Maxima.

| Verfahren    | Zeit in ms | Minimum bis Maximum in ms | Heap in MiB | RSS in MiB |
| ------------ | ---------: | ------------------------: | ----------: | ---------: |
| A · Text     |      0,453 |           0,399 bis 0,637 |       27,59 |     172,70 |
| B · Syntax   |     24,714 |         24,585 bis 25,409 |       34,43 |     174,70 |
| C · Semantik |    106,612 |       100,042 bis 144,732 |       75,59 |     241,48 |

Ladezeit und Prozessstart liegen außerhalb der Zeitmessung. Speicherwerte
umfassen den gesamten Prozess. Die Messung erlaubt keine Extrapolation auf
die Dauer eines Projekt-Scans. Die [frühere Messreihe](results/v1/profiles-initial.json)
vor der Erweiterung der Werkzeugabhängigkeiten bleibt separat erhalten.

## 27.12.2026 · Zweite Methodenreihe

[Protokoll und Messwerte R1–R6](experiments/04-semantik.md). Bei D auf
bekannten Aufgaben 16/16 positive, 6/6 unbestimmbare Belastungsfälle und
53/53 Quellpositionen. Die nachgelagerte Transferprobe ergibt 3/8 positive
und 4/4 unbestimmbare Fälle. Keine Bestätigung eines allgemeinen Recalls von
97 %. An 15 weiteren externen Quellpositionen kein Unterschied zwischen C, D
und E. Die vorherigen Ergebnisse bleiben die historische Vergleichsreihe.

## 27.12.2026 · Gegenprüfung

Die [dritte Messreihe](experiments/05-gegenpruefung.md) erhält die
historischen Sollwerte. D bestätigt 5 von 8 positiven Transferfällen
und erkennt 4 von 4 unbestimmbaren Fällen. Drei Callback-Verwendungen
bleiben wahrscheinlich. Im neuen, nach Quellpaketen getrennten Satz von
66 ausgewählten Positionen stimmen Referenz und aktuelle Verfahren mit
allen Markierungen überein.

In 37.493 Schritten lieferte die inkrementelle Fassung denselben Bericht
wie die vollständige Analyse. Bei der Typprüfung der 46 synthetischen
Konsumenten traten nach dem Versionswechsel 25 Fehlerfälle auf.
Die Referenz erzeugte bei 18 dieser Programme Prüfaufträge, die neue
Fassung bei 25. Auch 14 von 21 weiterhin fehlerfreien Programmen wurden
zur Prüfung vorgelegt. [Einzelbelege](results/v3/README.md) und
[Grenzen](LIMITATIONS.md) gehören zur Auswertung.
