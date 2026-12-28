# R5 · Speicherkontrolle

Die erste gemeinsame Messung der 14 Arbeitslasten zeigte teils höhere
Heap-Stichproben und kleinere RSS-Stichproben der überarbeiteten Fassung.
Die Heap-Werte eines Prozesses hängen vom Zeitpunkt der letzten
Speicherbereinigung sowie früheren Szenarien ab. Der Befund motiviert
eine getrennte Kontrolle. Der folgende Ablauf wurde vor dem ersten
isolierten Speichervergleich festgelegt.

- Sechs Paare frischer Node-Prozesse je Szenario in wechselnder Reihenfolge.
  Beide Fassungen erhalten dieselben Eingaben. Eingabe- und
  Ergebnisprüfsummen müssen innerhalb des Szenarios übereinstimmen.
- Szenarien sind die vollständige Analyse von 1.000 unabhängigen Dateien,
  eine Sitzung mit denselben Dateien und 50 punktuellen Änderungen,
  64 Konfigurationen mit je 20 Konsumenten und der Vergleich zweier
  Deklarationen mit 2.000 Exporten.
- Nach dem Erzeugen der Eingabe und am Ende wird jeweils eine explizite
  Speicherbereinigung angefordert. Erfasst werden die Heap-Belegung vor und
  nach dem Versuch, die Differenz und das bisherige RSS-Maximum des Prozesses.
  Das Endergebnis und eine gegebenenfalls angelegte Sitzung bleiben bis
  zur zweiten Messung erreichbar. Die ursprüngliche Eingabe bleibt erhalten.
- Der Median der sechs Werte ist beschreibend. Prozessspitzen umfassen den
  Start, den Compiler, Hashbildung bei den Zwischenschritten und das
  Eingabematerial. Die Heap-Differenz enthält auch Compiler-Caches und
  Laufzeiteffekte. Sie ist keine isolierte Objektgröße. Die erzwungene
  Speicherbereinigung gehört ausschließlich zum Experiment. Die regulären
  Zeitmessungen laufen weiterhin ohne diesen Eingriff.

Hypothese ist ein kleineres RSS-Maximum bei der Analyse unabhängiger Dateien
und der Sitzungsfolge. Für den gehaltenen Heap ist die Richtung offen. Die
Messung erbringt keinen allgemeinen Nachweis über Speicherlecks.
