# F1 · Metadaten und Konflikte

Am 26.12.2026 wurden vier gezielt gewählte Meldungen der GitHub Advisory Database
über OSV als reduzierte JSON-Eingaben fixiert. Eingaben und Lizenzen stehen in
[data](../../data/README.md). Der wiederholbare Import ergab 13 Paare aus ID und
npm-Paket für 11 verschiedene Paketnamen. Keines der Paare enthielt eine vom
Importer unterstützte strukturierte Funktionsliste. Diese Auswahl ist zu klein
und zu gezielt, um daraus eine Quote für das Ökosystem abzuleiten.

Der logische SHA-256-Wert des ersten Snapshots ist
`c613c62a5583d4f2c0bf4ff46379cfdb09f7dadfaeef0d57229a83797ac65121`.
Ein synthetischer Test lieferte unterschiedliche Funktionslisten aus zwei
Erweiterungsfeldern. Beide Namen wurden mit Ursprung und Konfliktmarker erhalten.
Die Referenz auf eine Funktion im Freitext blieb ohne Auswirkung. Das Verfahren
prüft die Struktur und kann die Bedeutung eines Fremdfeldes nicht verifizieren.
