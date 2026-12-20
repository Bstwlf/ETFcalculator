# ETF-Vorsorge-Simulator

Lokale Webanwendung zum transparenten Vergleich eines geförderten Altersvorsorgedepots mit einem privaten ETF-Depot. Die App benötigt kein Backend und lädt keine externen Bibliotheken.

## Starten

`index.html` in einem aktuellen Browser öffnen. Profile und Szenarien bleiben lokal im Browser gespeichert. Für einen PDF-Export die Schaltfläche **Szenario als PDF exportieren** verwenden und im Druckdialog „Als PDF speichern“ wählen.

## Projektaufbau

- `src/engine.js`: reine Berechnungslogik, ohne DOM- oder Speicherzugriffe.
- `src/storage.js`: lokale Szenarioverwaltung.
- `src/app.js`: Formular, Darstellung, Diagramme und Interaktionen.
- `tests/engine.test.cjs`: Unit-Tests mit Node.js-Bordmitteln (`npm test`).
- `docs/implementation-plan.md`: technische Reihenfolge und Abgrenzungen.
- `docs/tax-model.md`: Rechtsstand, Formeln und dokumentierte Vereinfachungen.

Die Zahlen sind eine Szenariorechnung und keine Steuer- oder Anlageberatung. Rechtliche Detailfragen und Abweichungen zwischen typischen Steuerfällen und der vereinfachten Modellierung sind in `docs/tax-model.md` offengelegt.
