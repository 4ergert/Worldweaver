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

Eine Gruppe entspricht einem Spielraum und besitzt eine eigene Welt. Der DM kann mehrere benannte Gruppen erstellen und Spieler können mehreren Gruppen beitreten und zwischen ihnen wechseln. Der DM bearbeitet den Weltnamen und die Beschreibung; Gruppenmitglieder sehen sie auf der Weltkarte. Die Taverne ist der gemeinsame Startort. In der Echtzeit-Teilnehmerliste kann der DM Spieler sehen und entfernen; entfernte Spieler dürfen mit dem Raumcode erneut beitreten. Über **Konto** sind Registrierung, Anmeldung und Passwort-Wiederherstellung mit E-Mail möglich. Dafür müssen die folgenden Supabase-Schritte einmalig eingerichtet werden. Charakterbearbeitung, Quests, interaktive Karten-Synchronisation und KI sind noch nicht implementiert. Die übrigen Ansichten bieten noch keinen vollständigen Zugriffsschutz und dürfen nicht für geheime Spieldaten verwendet werden.

Der Supabase-Client ist für das Worldweaver-Projekt eingerichtet. Beim Laden prüft die App die Erreichbarkeit der Supabase Auth API. Das bestätigt noch nicht, dass Datenbankzugriffe, Anmeldung oder Realtime eingerichtet sind.

Die Projekt-URL und der Publishable Key stehen in `src/app/core/supabase.config.ts` und sind im Browser sichtbar. Dort dürfen niemals Secret Keys, `service_role`-Schlüssel oder Datenbankpasswörter stehen. Berechtigungen müssen serverseitig durchgesetzt werden, insbesondere mit Row Level Security; der Raumcode allein darf keine DM-Rechte vergeben.

## Spielräume einrichten

1. Im Supabase-Dashboard unter **Authentication → Sign In / Providers** anonyme Anmeldungen aktivieren.
2. Im **SQL Editor** den Inhalt von `supabase/migrations/20261209000000_game_rooms.sql` einmalig ausführen.
3. Im **SQL Editor** auch den Inhalt von `supabase/migrations/20261209010000_room_participants.sql` einmalig ausführen. Er erlaubt dem DM den lesenden Zugriff auf seine Teilnehmer und aktiviert Realtime für die Teilnehmertabelle.
4. Im **SQL Editor** auch den Inhalt von `supabase/migrations/20261209020000_remove_participants.sql` einmalig ausführen. Er ergänzt das Entfernen und die Benachrichtigung der Spieler.
5. Im **SQL Editor** `supabase/migrations/20261209030000_room_presence.sql` und anschließend `supabase/migrations/20261209040000_allow_players_to_read_presence.sql` einmalig ausführen. Sie erlauben der Spielleitung und aktiven Spielern das Lesen sowie aktiven Spielern das Melden der Anwesenheit über private Realtime-Kanäle.
6. Im **SQL Editor** `supabase/migrations/20261209050000_multiple_groups.sql` einmalig ausführen. Bestehende Räume bleiben erhalten und erhalten zunächst einen Namen aus „Spielraum“ und ihrem Code.
7. Im **SQL Editor** `supabase/migrations/20261209060000_group_worlds.sql` einmalig ausführen. Die Migration erstellt eine eigene Welt je Gruppe und ergänzt die Taverne als Startort.
8. Im **SQL Editor** `supabase/migrations/20261209070000_sync_default_world_name.sql` einmalig ausführen. Die Migration synchronisiert den Standard-Weltnamen mit dem Gruppennamen.
9. Die App starten. In der Spielleitung eine Gruppe erstellen und in einem separaten Browserprofil unter Charakter mit dem Code und einem Anzeigenamen beitreten. Tabs im selben Profil teilen sich eine Sitzung. Neue Beitritte erscheinen in der Teilnehmerliste des DMs.

Für einen Test auf einem Notebook kann der DM im normalen Browserfenster bleiben und der Spieler die App in einem privaten Fenster öffnen. Weitere Spieler benötigen jeweils ein eigenes Browserprofil oder einen anderen Browser; private Fenster desselben Browsers teilen sich üblicherweise ebenfalls eine Sitzung. Die DM-Sitzung nicht durch Löschen der Browserdaten entfernen, da sonst der Zugang zum Raum verloren geht.

Die Liste zeigt den Online-Status beigetretener Spieler, solange deren Charakteransicht verbunden ist; auch ein Tab im Hintergrund zählt. Nach einem Verbindungsabbruch kann der Status verzögert wechseln. Ist die eigene Presence-Verbindung der Spielleitung unterbrochen, wird der Status als unbekannt angezeigt. Der Status ist eine clientseitige Anzeige und kein Identitäts- oder Berechtigungsnachweis. Realtime merkt sich Kanalberechtigungen während einer bestehenden Verbindung; ein entfernter Spieler beendet seine Presence-Verbindung in der App, serverseitig greift die Entziehung spätestens bei der nächsten Autorisierung. Beim Entfernen wird der Anzeigename gelöscht; ein inaktiver Mitgliedschaftsdatensatz mit Benutzer- und Raum-ID bleibt für die Echtzeit-Benachrichtigung erhalten. Das selbstständige Verlassen von Räumen ist noch nicht implementiert.

Anonyme Sitzungen sind an den Browser gebunden. Werden Browserdaten gelöscht oder das Gerät gewechselt, geht der Zugang verloren; insbesondere kann der DM seinen Raum dann nicht wiederherstellen. Vor einem öffentlichen Einsatz müssen anonyme Anmeldungen und Raumbeitritte gegen Missbrauch abgesichert werden, etwa mit CAPTCHA und geeigneten Limits.

Die gewählte Gruppe wird pro Rolle im aktuellen Browser-Tab gemerkt. Die Gruppenmitgliedschaft selbst liegt in Supabase; mit einem verknüpften Konto ist sie auch nach der Anmeldung auf einem anderen Gerät verfügbar. Bei Gast-Sitzungen bleibt der Zugang an das Browserprofil gebunden.

Die Spielleitung bearbeitet Namen und Beschreibung der gewählten Gruppenwelt unter **Spielleitung**. Auf **Weltkarte** wählen DM und Mitglieder eine ihrer Gruppen aus; Änderungen erscheinen dort über Realtime. Bei einer unterbrochenen Echtzeitverbindung kann man erneut verbinden. Die Tavernen-Grafik selbst ist öffentlich und weiterhin eine statische Prototypkarte. Nur der DM darf die Weltdaten bearbeiten; lesender Zugriff ist auf den DM und aktive Gruppenmitglieder begrenzt. Bereits angezeigte Daten können auf einem Gerät nicht nachträglich zuverlässig zurückgerufen werden.

## Konten einrichten

1. In Supabase unter **Authentication → Sign In / Providers** E-Mail-Anmeldung und die Bestätigung der E-Mail-Adresse aktivieren. Für die Verknüpfung von Gast-Sitzungen zusätzlich **Manual Linking** aktivieren.
2. Unter **Authentication → URL Configuration** die Site URL und erlaubte Redirect-URLs passend zur App setzen, z. B. `http://localhost:4200/konto` für lokale Tests. Die tatsächlich verwendete Adresse und der Port müssen freigegeben sein.
3. Für E-Mails an beliebige Nutzer einen eigenen SMTP-Dienst konfigurieren. Der Supabase-Standardversand ist auf Projektteam-Adressen beschränkt und stark limitiert.
4. Unter **Konto** registrieren oder anmelden. Eine Gast-Sitzung wird über **Konto erstellen** mit einer neuen E-Mail-Adresse verknüpft: erst die E-Mail bestätigen, danach das Passwort festlegen. Der Benutzer und seine Räume behalten dabei ihre IDs. Die E-Mail muss auf einer erlaubten App-Adresse geöffnet werden.

Ein Gast mit einem aktiven Raum kann nicht zu einem bestehenden Konto wechseln, da eine sichere Zusammenführung noch nicht implementiert ist. Die Sperre gilt auch für Bestätigungs- und Wiederherstellungslinks anderer Konten; den Link nach einem blockierten Versuch erneut anfordern. Für die Anmeldung bei einem bestehenden Konto kann ein anderes Browserprofil verwendet werden. Bereits verlorene Gast-Sitzungen lassen sich dadurch nicht wiederherstellen.

Neue Komponenten verwenden getrennte Dateien für TypeScript, HTML und SCSS.

```powershell
npm run build
npm test -- --watch=false
```
