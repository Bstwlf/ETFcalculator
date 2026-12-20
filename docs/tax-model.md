# Rechen- und Steuerannahmen

## Rechtsstand und amtliche Quellen

Quellen geprüft am 20. Dezember 2026. Dies ist eine technische Szenariorechnung, keine Rechts- oder Steuerberatung.

- [Altersvorsorgereformgesetz, BGBl. I 2026 Nr. 156](https://www.recht.bund.de/bgbl/1/2026/156/regelungstext.pdf)
- [EStG § 84 ab 2027 – Deutsche Rentenversicherung](https://rvrecht.deutsche-rentenversicherung.de/SharedDocs/rvRecht/05_Normen_und_Vertraege/02_C-K/EStG/0084/0084_2027_01_01.html)
- [EStG § 85 ab 2027 – Deutsche Rentenversicherung](https://rvrecht.deutsche-rentenversicherung.de/SharedDocs/rvRecht/05_Normen_und_Vertraege/02_C-K/EStG/0085/0085_2027_01_01.html)
- [EStG § 86 ab 2027 – Deutsche Rentenversicherung](https://rvrecht.deutsche-rentenversicherung.de/SharedDocs/rvRecht/05_Normen_und_Vertraege/02_C-K/EStG/0086/0086_2027_01_01.html)
- [EStG § 10a ab 2027 – Deutsche Rentenversicherung](https://rvrecht.deutsche-rentenversicherung.de/SharedDocs/rvRecht/05_Normen_und_Vertraege/02_C-K/EStG/0010a/0010a_2027_01_01.html)
- [BMF-FAQ zur Reform der privaten Altersvorsorge](https://www.bundesfinanzministerium.de/Content/DE/FAQ/reform-der-privaten-altersvorsorge.html)
- [EStG § 22 ab 2027 – Deutsche Rentenversicherung](https://rvrecht.deutsche-rentenversicherung.de/SharedDocs/rvRecht/05_Normen_und_Vertraege/02_C-K/EStG/0022/0022_2027_01_01.html)
- [EStG § 22 ab 2028 – Deutsche Rentenversicherung](https://rvrecht.deutsche-rentenversicherung.de/SharedDocs/rvRecht/05_Normen_und_Vertraege/02_C-K/EStG/0022/0022_2028_01_01.html)
- [EStG § 20 – Bundesministerium der Justiz](https://www.gesetze-im-internet.de/estg/__20.html)
- [EStG § 32d – Bundesministerium der Justiz](https://www.gesetze-im-internet.de/estg/__32d.html)
- [InvStG § 18 Vorabpauschale – Bundesministerium der Justiz](https://www.gesetze-im-internet.de/invstg_2018/__18.html)
- [InvStG § 19 Veräußerungsgewinn – Bundesministerium der Justiz](https://www.gesetze-im-internet.de/invstg_2018/__19.html)
- [InvStG § 20 Teilfreistellung – Bundesministerium der Justiz](https://www.gesetze-im-internet.de/invstg_2018/__20.html)
- [BMF-Basiszins für die Vorabpauschale 2026: 3,20 %](https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Steuerarten/Investmentsteuer/2026-01-13-basiszins-berechnung-vorabpauschale.html)

## Gefördertes Depot

Beiträge oberhalb von 1.800 Euro pro Kalenderjahr werden im Modell als nicht gefördert geführt (bis zur Produktgrenze von 6.840 Euro jährlich). Bei der Auszahlung wird der geförderte Anteil voll mit dem eingegebenen effektiven Einkommensteuersatz belastet. Für den nicht geförderten Anteil führt die Engine eine vereinfachte Beitragsbasis mit. Bei jeder Auszahlung wird dieser Anteil proportional entnommen; besteuert wird nur der anteilige Gewinn. Ab 62 Jahren und bei mindestens zwölf Jahren Vertragslaufzeit wird dafür die hälftige Gewinnbesteuerung angesetzt (§ 22 Nummer 5 Satz 2 Buchstabe c in Verbindung mit § 20 Absatz 1 Nummer 6 Satz 2 EStG). Das ist eine vereinfachte Mischkonten-Aufteilung; die reale Vertragsabrechnung kann abweichen. Siehe auch die [BMF-FAQ zur Reform der privaten Altersvorsorge](https://www.bundesfinanzministerium.de/Content/DE/FAQ/reform-der-privaten-altersvorsorge.html).

Die Förderkonfiguration steht zentral in `src/engine.js`. Für unmittelbare Berechtigung gilt ab 2027 die Staffel 50 % auf die ersten 360 € und 25 % auf den Beitragsteil von 360,01 € bis 1.800 €. Für Zulagen müssen mindestens 120 € Eigenbeitrag im Beitragsjahr geleistet werden. Die Kinderzulage beträgt 100 % der Beiträge, höchstens 300 € je Kind, sofern für das Kind im relevanten Jahr Kindergeld gegenüber der berechtigten Person festgesetzt ist. Das Modell deckelt die Kinderzulage zusätzlich auf den geleisteten Eigenbeitrag und vergibt jede Kind-ID nur einmal. Das Alter für den einmaligen Berufseinsteigerbonus wird am 1. Januar des Beitragsjahres bestimmt; ein bereits bezogener Bonus wird nicht erneut angesetzt.

Die mögliche Grundzulage aus Eigenbeiträgen wird im Grundmodell nur für als unmittelbar berechtigt markierte Personen gezahlt. Beiträge bis 1.800 € je Jahr sind dem geförderten Anteil zugerechnet. Höhere Beiträge bis zur Produktgrenze von 6.840 € werden als nicht gefördert geführt. Mittelbare Ehegattenzulage und Ehegatten-/Familienförderung bleiben außerhalb des Grundprofils.

Während der Ansparphase fallen im geförderten Depot keine laufenden Steuerabzüge an. In der Auszahlungsphase ist die standardmäßige Rechnung für vollständig gefördertes Vertragsguthaben `Bruttoentnahme × persönlicher Steuersatz im Ruhestand`. Das bildet § 22 Nummer 5 EStG als flachen effektiven Satz ab. Nicht geförderte Vertragsbeiträge können andere Regeln auslösen und sind im Standardprofil nicht enthalten.

Für die Auszahlung wird der geförderte Anteil voll mit dem eingegebenen effektiven Einkommensteuersatz belastet. Für den nicht geförderten Anteil führt die Engine eine vereinfachte Beitragsbasis mit. Bei jeder Auszahlung wird der Anteil proportional entnommen; besteuert wird nur der anteilige Gewinn. Ab 62 Jahren und bei mindestens zwölf Jahren Vertragslaufzeit wird dafür die hälftige Gewinnbesteuerung angesetzt (§ 22 Nummer 5 Satz 2 Buchstabe c i. V. m. § 20 Absatz 1 Nummer 6 Satz 2 EStG). Das ist eine vereinfachte Mischkonten-Aufteilung; die reale Vertragsabrechnung kann abweichen.

Die Günstigerprüfung wird nicht als versteckte Rendite im Vertrag verbucht. Eine belastbare Rechnung bräuchte das zu versteuernde Einkommen und den Einkommensteuertarif für jedes Beitragsjahr; ein vereinfachter Grenzsteuersatz kann lediglich als separate außervertragliche Steuerentlastung ausgewiesen werden.

## Freies ETF-Depot

Standardannahme: ein thesaurierender qualifizierender Aktienfonds, daher 30 % Teilfreistellung und 70 % steuerpflichtiger Anteil (§ 20 InvStG). Andere Fondsarten müssen eine andere Teilfreistellung erhalten. Laufende Gesamtkosten mindern die Rendite jedes Monats. Mangels Fonds-/Kursdaten wird eine konstante angenommene Rendite modelliert. Das freie Depot investiert die gesamte eingegebene Monatssparrate.

Die Vorabpauschale folgt § 18 InvStG in einem vereinfachten Modell pro Anteilslos: Basisertrag = Jahresanfangswert × 70 % des amtlichen Basiszinses; begrenzt durch positive Wertentwicklung einschließlich angenommener Ausschüttungen, im Erwerbsjahr monatsanteilig. Das Modell nimmt keine Ausschüttungen an. Der amtliche Basiszins von 3,20 % gilt ausschließlich für 2026. Für einzelne Kalenderjahre können manuelle Overrides gesetzt werden; auf Jahre ohne Override wird eine ausdrücklich bezeichnete Zukunftsannahme angewendet. Der vorgegebene Startwert von 3,20 % ist keine Prognose. Die angesetzte Vorabpauschale wird als volle Summe je Los gespeichert und bei späterem Verkauf einmal vom Veräußerungsgewinn abgezogen (§ 19 InvStG). Sie wird separat als jährlicher Kapitalertrag gebucht; die 30-%-Teilfreistellung wirkt auf steuerpflichtige Investmenterträge.

FIFO-Lots enthalten Stückzahl, Kaufwert und kumulierte angesetzte Vorabpauschale. Ein Verkauf bucht Vorabpauschalen proportional zu den veräußerten Anteilen aus. Wiederkäufe legen ein neues Los mit aktuellem Anschaffungswert an. Damit werden bereits berücksichtigte Vorabpauschalen nicht ein zweites Mal besteuert.

Tax-Gain-Harvesting realisiert jährlich so viel steuerpflichtigen Gewinn wie zum Auffüllen des für dieses Depot noch verfügbaren Sparer-Pauschbetrags nötig ist. Die realisierten Stücke werden direkt zum aktuellen Modellkurs neu gekauft. Das setzt voraus, dass keine Transaktionskosten, Spreads, Ausschüttungen, Verluste aus anderen Kapitalanlagen oder sonstigen Kapitalerträge mit dem Freibetrag konkurrieren. Der Sparer-Pauschbetrag beträgt derzeit 1.000 € beziehungsweise 2.000 € bei Zusammenveranlagung (§ 20 Absatz 9 EStG); in der App ist die noch freie Zuteilung für dieses Depot editierbar.

Die angenommene Steuer auf positive Kapitalerträge ist 25 % Kapitalertragsteuer plus Solidaritätszuschlag von 5,5 % auf die Steuer, effektiv 26,375 % ohne Kirchensteuer. Kirchensteuer, ausländische Steuer, Verlustverrechnungstöpfe, Quellenabzüge, Wechselkurse und der genaue Steuerabzugstermin sind nicht enthalten. Die Steuer wird aus dem simulierten Vermögen finanziert. Das ist konservativ, wenn Steuern tatsächlich aus externem Einkommen bezahlt würden.

## Entnahmephase und Vergleich

Beide Varianten verwenden dieselben monatlichen Markt- und Kostenannahmen. Das geförderte Depot investiert höchstens 6.840 € pro Jahr; eine höhere eingegebene Sparrate wird dort nicht investiert und als Überschuss ausgewiesen. Das freie ETF-Depot investiert die volle Sparrate. Daher fließt bei Sparraten über dem Produktlimit nicht dieselbe Summe in beide Vergleichsvarianten; die ausgewiesenen Vermögen sind kein Vergleich gleicher investierter Gesamtbudgets. Je Depot wird ein fester Bruttobetrag berechnet, der das anfängliche Vermögen bei gleichbleibender Rendite bis zum gewählten Endalter rechnerisch aufbraucht. Damit sind die Brutto-Beträge der Varianten unterschiedlich, die Strategie ist aber gleich. Die Nettobeträge unterscheiden sich aufgrund der jeweiligen Steuer.

Beim geförderten Depot werden Auszahlungen pauschal mit dem angegebenen effektiven Steuersatz belastet. Beim freien Depot wird je Monatsentnahme FIFO verkauft; Gewinn abzüglich bereits berücksichtigter Vorabpauschale unterliegt nach Teilfreistellung der Kapitalertragsteuer. Der Sparer-Pauschbetrag wird je Kalenderjahr höchstens einmal berücksichtigt. Die Monatsnettoauszahlung wird als Monatsäquivalent nach modellierter Steuerreserve dargestellt.

Die App modelliert weder die progressive individuelle Einkommensteuer noch konkrete Produktregeln, Teilkapitalauszahlungen, die ab 85 mögliche Verrentung, Pflichtversicherungsbeiträge, Inflation oder eine Garantie. Kind- und Haushalts-IDs bleiben beim Speichern und Ableiten von Szenarien stabil; eine Familienauswertung über mehrere Szenarien oder Verträge hinweg ist nicht enthalten. Die Ergebnisse sind Orientierungsszenarien, keine individuelle Vertrags- oder Steuerberechnung. Das gewünschte Endalter 90 kann daher über den rechtlichen Mindestzeitraum eines Produkts hinaus als Vergleichshorizont genutzt werden, ist aber keine Aussage über die Zertifizierungsfähigkeit eines konkreten Vertrags.
