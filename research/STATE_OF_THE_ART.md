# Stand der Technik

Quellenstand 26.12.2026. Diese gezielte Übersicht ist keine systematische
Literaturübersicht. Die Quellen stützen eine fachliche Einordnung. Es wurde kein
Leistungsvergleich mit den genannten Fremdwerkzeugen durchgeführt.

## Meldungen und Metadaten

[OSV](https://ossf.github.io/osv-schema/) modelliert betroffene Pakete, Versionen,
Bereichsereignisse, Aliase und Erweiterungsfelder. Die Bedeutung der Erweiterungen
hängt vom Herausgeber ab. Aus dem Format allein folgt keine einheitliche
Funktionsliste für npm. Die [GitHub Advisory Database](https://github.com/github/advisory-database)
ist eine öffentliche Quelle mit maschinenlesbaren Datensätzen. Die
[Übersicht der OSV-Datenquellen](https://google.github.io/osv.dev/data/) zeigt
unterschiedliche Lizenzbedingungen je Quelle.

[JsVul](https://github.com/jsvul/jsvul) und der zugehörige
[Preprint von Viszkok und Hegedűs](https://arxiv.org/abs/2609.38012) betrachten
JavaScript- und TypeScript-Funktionen vor und nach Änderungen. Das ist eine
andere Untersuchungseinheit als ein belegter Exportname in einem konkreten
npm-Advisory. ReachScope importiert weder diese Trainingslabels noch aus Patches
abgeleitete Funktionszuordnungen.

## Verwendung, Aufrufgraph und Datenfluss

[Møller, Nielsen und Torp, OOPSLA 2020](https://cs.au.dk/~amoeller/papers/tapir/)
beschreiben mit TAPIR die Lokalisierung betroffener API-Nutzungen bei
Bibliotheksänderungen. Die Unterscheidung zwischen Zugriffsmuster, Fundstelle und
Vertrauen ist für das Inventar relevant. [Nielsen, Torp und Møller, ISSTA 2021](https://cs.au.dk/~amoeller/papers/jam/)
untersuchen modulare Aufrufgraphen für Node.js. Die Arbeit verdeutlicht, wie viel
zusätzliche Information über einzelne Bindungen hinaus für transitive Aussagen
erforderlich ist.

[Jelly](https://github.com/cs-au-dk/jelly) verbindet unter anderem
Points-to-Analyse, Aufrufgraphen und Bibliothekszugriffspfade. Die Arbeit von
[Laursen, Xu und Møller, PLDI 2024](https://cs.au.dk/~amoeller/papers/approx/)
untersucht eine Ergänzung der statischen Analyse durch approximative Interpretation
bei dynamischen Eigenschaften. Im vorliegenden Versuch wird fremder Anwendungscode
niemals ausgeführt. [CodeQL](https://codeql.github.com/docs/codeql-language-guides/analyzing-data-flow-in-javascript-and-typescript/)
zeigt die Unterscheidung zwischen Syntaxknoten, lokalem und globalem Datenfluss.
ReachScope behandelt lediglich ausgewählte lokale Wertpfade. Eine allgemeine
Datenflussanalyse oder ein vollständiger Aufrufgraph ist hier nicht implementiert.

## Einordnung im Werkzeugumfeld

[OSV-Scanner](https://google.github.io/osv-scanner/usage/scan-source) untersucht
unter anderem Lockfiles und bietet für unterstützte Sprachen Aufrufanalysen.
[govulncheck](https://pkg.go.dev/golang.org/x/vuln/cmd/govulncheck) nutzt Go-Quellen
oder Binärsymbole zur Eingrenzung bekannter Meldungen. Deren Sprach- und
Metadatenannahmen lassen sich nicht unverändert auf Vue-Templates übertragen.
[OWASP Dependency-Track](https://dependencytrack.org/) betrachtet Komponenten und
Risiken auf Basis von Softwarestücklisten über Projekte hinweg.

[OpenVEX](https://github.com/openvex/spec/blob/main/OPENVEX-SPEC.md) und
[CycloneDX VEX](https://cyclonedx.org/capabilities/vex/) transportieren Aussagen
zur Betroffenheit eines Produkts. Ein einzelner fehlender statischer Treffer trägt
eine solche Aussage nicht. ReachScope erstellt daher keine automatischen
Entwarnungen und entfernt keine Meldungen aus einem Paketvergleich.

Die hier untersuchte Kombination aus belegter Feldherkunft, SFC-Positionen und
Vergleich kontrollierter Verfahren ist eine konkrete Fragestellung. Aus dieser
Quellenauswahl folgt kein Nachweis weltweiter Neuartigkeit.

## Methodischer Vergleich R1–R6

[Protokoll 04](experiments/04-semantik.md) trennt den experimentellen Vergleich
mit der TypeScript Compiler API von der fachlichen Einordnung von Jelly und Vue
Language Tools. Eine gemeinsame, unabhängig annotierte Referenz für Aufrufgraph,
Sprachdienst und lokale Exportverwendung bleibt offen.
