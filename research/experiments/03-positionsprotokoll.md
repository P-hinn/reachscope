# F5 · Protokoll zur positionsgenauen Erfassung

Am 26.12.2026 nach den beiden v1-Vergleichen und den ersten Pakettests festgelegt.
Die bisherige Zielgröße kann zusätzliche Fehler in einem bereits positiv erkannten
Fall verdecken. Für die ergänzende Prüfung wird der aktuelle Analyzer vor der
Auswertung festgeschrieben. Es erfolgt keine Anpassung an die neuen Ergebnisse
innerhalb dieses Versuchs.

## Fragestellung

Wie oft stimmt jede einzelne direkte Aufrufstelle mit dem manuell festgelegten
Paket, Export, Pfad, der Zeile und der Spalte überein? Wie viele vollständige
Projekte haben eine exakt übereinstimmende Ergebnismenge? Die Vermutung lautet,
dass eine Präsenzprüfung auf Projektebene mindestens einen Lokalisierungsfehler
oder eine ausgelassene weitere Aufrufstelle verdeckt. Wenn die Mengen für alle
Projekte mit gleichem Paket- und Exportbestand identisch sind, wird die Vermutung
für diese Stichprobe verworfen.

## Festlegung vor dem Messlauf

Vier Gruppen mit je sechs neuen, selbst erstellten Dateikarten kombinieren
direkte Verwendung, Modulgrenzen, lokale Wertweitergabe und Vue. Es gibt keine
Zufallsauswahl oder unabhängige Zweitannotation. Bewertet werden ausschließlich
statische direkte Aufrufe und Konstruktoraufrufe der beiden Testbibliotheken.
Methoden auf einem exportierten Objekt tragen den qualifizierten Namen.
Eine Funktionsübergabe als Wert und ein Komponententag sind keine Aufrufstelle.

- Eine Marke wie `«ink:paint»` steht vor dem ersten Zeichen des erwarteten
  Bezeichners. Bei einem Elementzugriff ist es das erste Zeichen des Indexausdrucks.
  Die Spalte zählt UTF-16-Codeeinheiten ab eins. CRLF zählt als ein Zeilenumbruch.
- Das Auswertungsprogramm entfernt alle Marken, bevor es die Dateien an die
  normale Inventarfunktion übergibt. Die Funktion erhält keine Fallnummern,
  Zielnamen oder Sollkoordinaten.
- Ein Treffer verlangt Übereinstimmung des gesamten Tupels. Eine falsche
  Position erzeugt eine fehlende und eine überschüssige Stelle. Eine Enthaltung
  auf einer erwarteten Stelle gilt als verpasst. Ergänzend werden die Anzahlen
  von UNKNOWN und Diagnosen protokolliert.
- Die gröbere Vergleichsgröße reduziert jede Menge auf eindeutige Paare aus
  Paket und Symbol im Projekt. Eine negative Kontrolle kann damit ebenfalls
  vollständig übereinstimmen. Precision, Recall und F1 über alle Stellen werden
  aus den summierten Anzahlen wie im Hauptversuch berechnet.
- Die Messung erfolgt zweimal mit identischen Eingaben. Eingabe- und
  Quelltextprüfsummen stehen beim Ergebnis. Nachträgliche Änderungen an der
  Eingabe erfordern eine neue Version. Eine neue Methode braucht einen getrennten
  Lauf. Die frühere Auswertung der Verfahren A, B und C bleibt unberührt.
