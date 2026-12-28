# Messreihe v3

[Versuch, Methoden und Auswertung](../../experiments/05-gegenpruefung.md)
beschreiben die Ergebnisse. Die Versionsnummer gilt für die Messreihe.
Die Berichtsformate der Bibliotheken und der CLI behalten ihre eigenen
Versionsnummern.

## Befehle

Vom Stamm des vertrauenswürdigen ReachScope-Arbeitsbereichs aus mit
den festgelegten Node- und pnpm-Versionen und den installierten
Abhängigkeiten des Lockfiles ausführen.

```sh
pnpm research:verify
pnpm research:v2:verify
pnpm research:v3:verify
pnpm research:v3:stress
```

Die ersten beiden Prüfungen verwenden die [Referenz](../../benchmarks/reference/README.md).
Die dritte verwendet die aktive Analyse, bei den Vergleichen auch die
Referenz. Die vierte wiederholt die erweiterten Editierfolgen. Die Prozesse
verwenden temporäre Kopien der benötigten ReachScope-Quellen und die lokal
vorliegenden Werkzeuge. Für die Quellstellen müssen die im Lockfile
festgelegten Pakete im pnpm-Verzeichnis vorhanden sein. Geprüft werden
Dateinamen, Paketversionen und SHA-256-Prüfsummen. Kein Paket der untersuchten
Anwendungen wird installiert.

Die folgenden Befehle erzeugen mit der aktiven
[Revision 3.1](../v3.1/README.md) Ausgaben in `artifacts/research/results/v3.1`.
Die frühere Versuchsfassung verwendete `artifacts/research/results/v3`.

```sh
pnpm research:v3
node scripts/differential.ts --extended
pnpm research:v3:profile
pnpm research:v3:memory
```

Die ersten beiden Befehle erzeugen deterministische Resultate. Die beiden
letzten Befehle erzeugen eigene Laufzeit- und Speicherbeobachtungen.
Prozessumgebung und Aufwärmverhalten beeinflussen die Einzelwerte.

## Dateien

- `compatibility.json` enthält die Inhaltsprüfsummen der fünf unveränderten
  v1-Ausgaben einschließlich kontrollierter Ausführungen. Die gesonderte
  Positionsprüfung steht in `locations.json`.
- `development.json`, `regression.json`, `validation.json`, `challenge.json`
  und `transfer.json` enthalten Auswertungen und alle abweichenden Zeilen
  gegenüber [v2](../v2/revised). Die Tabelle entsteht durch Ersetzen der
  Zeilen derselben ID unter Beibehaltung der Reihenfolge. `rowsSha256`
  bezieht sich auf die vollständige Tabelle in kanonischer JSON-Darstellung.
  Die vollständigen neuen Tabellen entstehen außerdem unter `raw/` im
  Ausgabeverzeichnis.
- `independent.json` und `sources.json` wiederholen die ursprünglichen
  Fremdquellenkontrollen. `initial-source-points.json` und `source-points.json`
  erfassen die erste zusätzliche Stichprobe vor und nach der Anpassung.
  `initial-holdout.json` und `holdout.json` trennen Erst- und Wiederholungslauf
  der weiteren Stichprobe.
- `surfaces.json` und `local-types.json` enthalten Soll- und Istwerte
  zu jeweils 36 Deklarationspaaren. `consumers.json` enthält die getrennten
  Typprüfungen der 46 Konsumenten und die jeweiligen Prüfaufträge.
  `initial-consumers.json` bewahrt den ersten Durchlauf vor der gesonderten
  Einordnung ausschließlich als Typ importierter Werte.
- `edits.json` protokolliert den Grundvergleich, `extended.json` den
  einschließenden Langlauf. Die einzelnen Schritte sind deterministisch in
  `scripts/edit-trial.ts` erzeugt. Die Dateien halten zusätzlich zu den
  Zählern Prüfsummen und begrenzte Beispiele für Abweichungen vor.
- `profiles.json` und `memory.json` enthalten Einzelmessungen und Mediane.
  `preflight-profiles.json` bewahrt die Voruntersuchung mit zwölf Szenarien,
  `pre-optimization-profiles.json` den ersten Lauf mit 14 Szenarien.
  `profiles-after-migration.json` dokumentiert die erneute Zeitmessung nach
  der Korrektur des Datenbankzugriffs. Der Befehl `pnpm research:v3:profile`
  erzeugt die eigene Messung unter dem Dateinamen `profiles.json`.
- `stages.json` bewahrt die Methoden- und Dateiprüfsummen der deterministischen
  Zwischenstände. Bei diesen gemeinsamen Dateien unterscheiden sich die
  Zwischenstände vom letzten Lauf ausschließlich im Feld `method`.
  Der frühere Dateiinhalt ist durch Einsetzen dieser Prüfsumme rekonstruierbar.
  Die Zwischenstände sind keine unabhängig ausführbaren Quellarchive.
  Die Referenz und die aktive Fassung sind separat ausführbar.

Die Eingaben stehen unter [benchmarks/v3](../../benchmarks/v3/PROTOKOLL.md).
Die Methodenprüfsumme umfasst den verwendeten ReachScope-Quellstand der
Analysepakete, Versuchsskripte, Referenzmanifest, Basis-Compilerkonfiguration
und Lockfile. Daten, Messwerte und Hypothesen sind getrennt aufbewahrt.
