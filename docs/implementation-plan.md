# Technischer Implementierungsplan

Stand: 20. Dezember 2026

## Ziel und Architektur

Eine eigenständige Browseranwendung aus statischem HTML, CSS und Vanilla JavaScript. Keine Serverkomponente, keine externen Laufzeitabhängigkeiten und keine Abrufe nach dem Laden. Die Berechnungsengine ist ein reines Modul: Eingaben hinein, unveränderliche Ergebnisobjekte mit Jahresverläufen und Prüfwerten heraus. DOM, Persistenz und Export liegen außerhalb der Engine.

## Anforderungen und Arbeitsphasen

1. **Fundament:** Projektstruktur, Profil und Rentenbeginn, Kinderkarten mit stabilen IDs innerhalb eines Haushalts, zentrale Förderkonfiguration, Speicherung und wieder ladbare Szenarien.
2. **Anspar-Engine:** monatliche Kontobewegungen, zentrale Zulagenregeln, Depotkosten, private ETF-Steuerlots, FIFO, Vorabpauschale und jährliches Tax-Gain-Harvesting.
3. **Auszahlung:** einheitlicher horizonbasierter Entnahmeplan, Besteuerung nach Kontotyp, Restvermögen und nachvollziehbare Jahresprotokolle.
4. **Oberfläche:** unmittelbare Neuberechnung, Kennzahlen, Verlaufskurven und Steuersensitivität.
5. **Export und Qualität:** druckoptimierter A4-Bericht, lokale Szenarien, Unit-Tests für Formeln und Invarianten.

Jede Phase soll für sich lokal startbar bleiben. Die Rechenmodule liefern außerdem Prüfdaten, damit Förderbeiträge, Steuerbasen, Lots und Entnahmen pro Jahr nachvollzogen werden können.

## Quellenprüfung und fachliche Entscheidungen

Das Altersvorsorgereformgesetz (BGBl. I 2026 Nr. 156) ist verkündet. Die neuen Förderregeln gelten überwiegend ab 1. Januar 2027; weitere Änderungen, darunter Teile der Besteuerung und Vertragsregeln, gelten ab 2028. Maßgeblich sind deshalb die nach Beitrags- beziehungsweise Auszahlungsjahr geltenden Fassungen und nicht die noch sichtbaren alten Riester-Werte auf einzelnen EStG-Einzelseiten.

- Grundzulage ab 2027: 50 % auf Eigenbeiträge bis 360 €, danach 25 % bis 1.800 €; somit höchstens 540 €. Berufseinsteigerbonus einmalig 200 € unter 25 Jahren. Für mittelbar berechtigte Ehegatten gelten Sonderregeln und ein Höchstbetrag von 175 €.
- Kinderzulage ab 2027: 100 % der Beiträge, höchstens 300 € je Kind. Mindestens 120 € Jahresbeitrag sind Voraussetzung für Zulagen. Kindergeld muss im jeweiligen Jahr gegenüber einem zulageberechtigten Elternteil festgesetzt sein.
- Förderberechtigung ist ein Rechtsstatus und lässt sich aus dem Geburtsdatum nicht herleiten. Die App fragt die unmittelbare Berechtigung als Nutzerangabe ab; die gesetzlichen Personengruppen werden erläutert.
- Jahresbeiträge bis 1.800 € sind im Modell dem geförderten Anteil zugerechnet. Beiträge oberhalb davon werden bis zur Produktgrenze von 6.840 € jährlich als nicht gefördert geführt und in der Auszahlung mit eigener Beitragsbasis behandelt.
- Das geförderte Depot wird bei 6.840 € Jahresbeitrag begrenzt. Eine darüberliegende Monatssparrate wird im geförderten Modell nicht investiert und als Überschuss ausgewiesen; das freie ETF-Depot investiert die volle Sparrate. Die Vermögenswerte vergleichen daher nicht dieselbe investierte Gesamtsumme.
- Das Kindergeld und damit die Kinderzulage lassen sich nicht für die gesamte Zukunft allein aus dem Alter bestimmen. Ausbildung, Arbeitssuche, Behinderung, Anspruchsinhaber und Zuordnung der Eltern sind relevant. Die Kinderkarte führt deshalb ein vom Nutzer bestätigbares Förderende als Szenarioannahme; die Berechtigung muss je Jahr prüfbar bleiben.
- Die Günstigerprüfung nach § 10a EStG hängt von den persönlichen Einkommens- und Veranlagungsdaten ab. Der Rentensteuersatz allein reicht dafür nicht. Sie wird als gesonderter, erklärter Näherungswert geführt und fließt nicht stillschweigend in das Vertragsvermögen ein.
- Für geförderte Leistungen gilt nachgelagerte Besteuerung; ein Auszahlungsplan aus ausschließlich gefördertem Vermögen wird vereinfachend mit dem angegebenen effektiven Einkommensteuersatz belastet. Der progressive Einkommensteuertarif, sonstige Alterseinkünfte, Soli-Ausnahmen, Kranken- und Pflegeversicherung und Kirchensteuer sind dafür weitere nötige Eingaben und in dieser Version nicht simuliert.
- Beim freien ETF wird ein qualifizierender Aktienfonds mit 30 % Teilfreistellung angenommen. Der Sparer-Pauschbetrag ist nur in der vom Nutzer für dieses Depot noch verfügbaren Höhe angesetzt, weil er mit anderen Konten und Einkünften geteilt wird.
- Die Vorabpauschale benötigt einen jährlich amtlich bekanntgegebenen Basiszins. 3,20 % ist der Jahreswert für 2026. Die App speichert Jahres-Overrides und eine klar benannte Zukunftsannahme für Jahre ohne Override; die Zukunftsannahme ist keine Prognose.
- Das Alter für den einmaligen Einsteigerbonus wird am 1. Januar des Beitragsjahres bestimmt. Ein bereits bezogener Bonus wird als Profilannahme erfasst und nicht erneut angesetzt.
- Die Auszahlungsphase vergleicht dieselbe Entnahmeregel: jede Variante erhält einen anhand gleicher Laufzeit und Renditeannahme berechneten Brutto-Auszahlungsplan. Der Nettozufluss darf sich wegen der Steuern unterscheiden. Das Endalter 90 ist ein Rechenszenario, kein Produktversprechen.

## Offene beziehungsweise nur näherungsweise abbildbare Punkte

1. **Förderstatus:** Vor einer individuellen Rechtsprüfung kann die App die Förderberechtigung nur anhand einer Nutzerauswahl annehmen. Sonderfälle wie Wohnsitz im Ausland, Sonderregime oder mehrere Verträge bleiben außerhalb des Grundmodells.
2. **Kinder:** Förderende ist je Kind eine Jahresannahme, kein automatisches Ergebnis aus dem Alter. Kind- und Haushalts-IDs bleiben beim Ableiten und Speichern von Alternativszenarien stabil. Neu angelegte Kinder erhalten neue IDs; unabhängige Haushalte dürfen keine IDs teilen. Eine haushaltsübergreifende Familienauswertung ist in dieser Version nicht enthalten.
3. **Günstigerprüfung:** Exakte Berechnung erfordert das zu versteuernde Einkommen und vollständige steuerliche Eckdaten. Der Schalter zeigt in dieser Version nur einen separaten Sensitivitätswert anhand eines vorgegebenen Grenzsteuersatzes.
4. **Kapitalertragsteuer:** Verlusttöpfe, ausländische Quellensteuer, Kirchensteuer, Ausschüttungen, mehrere Fonds, Transaktionskosten, Steuerbescheinigungen und abweichende Veranlagung werden nicht vollumfänglich modelliert.
5. **Auszahlung:** Gesetzliche Mindestlaufzeiten und konkrete Zertifizierungsbedingungen für Produkt-Auszahlungspläne müssen von einer späteren Produktversion separat geprüft werden. Der freie Entnahmeplan ist ein Vergleichsszenario.
6. **Inflation:** Alle Beträge bleiben nominal. Ein Inflationspfad kann später als eigene Vergleichsansicht ergänzt werden.

## Geplante Invarianten und Tests

- Zulage ist null, wenn der Eigenbeitrag die gesetzliche Mindestsparleistung nicht erreicht; Staffel und Höchstwerte stimmen mit den gesetzlichen Eckpunkten überein.
- Eine Kind-ID kann je Beitragsjahr höchstens einer Person / einem Vertrag Zulage zuordnen.
- Anteilssummen, Anschaffungskosten und angesetzte Vorabpauschalen werden für FIFO-Verkäufe proportional aus den Lots ausgebucht.
- Auf bereits mit Vorabpauschale angesetzte Gewinne wird bei späterer Veräußerung keine zweite Steuerbasis gebildet.
- Eine Wiederanlage im Tax-Gain-Harvesting setzt für die verkauften Stücke einen neuen Einstandskurs.
- Das geplante Bruttovermögen darf nicht unter null fallen; die letzte Auszahlung wird auf den verfügbaren Betrag begrenzt.
- Eine konstante Einzahlung ohne Rendite muss je Depot exakt der Summe der tatsächlich investierten Eigenbeiträge plus Zulagen entsprechen; ein Überschuss oberhalb der Förderproduktgrenze wird separat ausgewiesen.
