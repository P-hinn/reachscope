# Reproduktion der Vergleichsstudie

1. Node 26.15.1 und pnpm 12.31.0 verwenden. Den Workspace mit
   `pnpm install --frozen-lockfile` einrichten. Bei lokal vorliegenden Paketen und
   Registry-Metadaten zusätzlich `--offline` verwenden.
2. `pnpm research:verify` baut die Module, wiederholt die deterministischen
   Berechnungen und vergleicht die sechs stabilen Dateien einschließlich der Positionsprüfung mit dem Archiv.
3. `pnpm research:run` erzeugt unter `artifacts/research/v1` neue Dateien einschließlich
   der zeitabhängigen Profile. Das Archiv bleibt unverändert. Eingabedateien in
   `research/benchmarks/v1` sind von beiden Befehlen nur lesbar zu behandeln.
4. Für einzelne Vorhersageberichte `pnpm reachscope benchmark --format json`
   ausführen. `--challenge` wählt den Belastungssatz. `--baseline` stellt die
   jeweilige Erstvariante nach. Einzelberichte führen keinen Anwendungscode aus.

Die Versuchsskripte unter scripts enthalten explizite Imports von sieben
Kontrollprogrammen. Nur diese vertrauenswürdigen, im Repository enthaltenen
Testprogramme werden im Rahmen des Laufzeitversuchs zusätzlich ausgeführt.
Für die Auswertung fremder Projekte werden diese Skripte nicht benötigt.
