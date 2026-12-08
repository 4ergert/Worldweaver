# Worldweaver

Ein früher Angular-Prototyp für ein gemeinsames Online-Rollenspiel.

## Starten

Node.js und npm werden benötigt. Mit Node.js 24.14 wurde das Projekt getestet.

```powershell
npm install
npm start
```

Anschließend `http://localhost:4200` im Browser öffnen. Über die Navigation lassen sich die Tablet-Karte, die DM-Ansicht und die Charakteransicht auch in mehreren Browserfenstern betrachten.

## Stand

Die drei Ansichten und die Tavernenkarte sind eine statische Vorschau. Spielräume, Charakterbearbeitung, Anmeldung, Rollen, Online-Synchronisation, Supabase und KI sind noch nicht implementiert. Die Ansichten bieten derzeit keinen Zugriffsschutz und dürfen nicht für geheime Spieldaten verwendet werden.

Supabase wird angebunden, sobald ein Projekt eingerichtet ist. Berechtigungen müssen serverseitig durchgesetzt werden; der Raumcode allein darf keine DM-Rechte vergeben.

```powershell
npm run build
npm test -- --watch=false
```
