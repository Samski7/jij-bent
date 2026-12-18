# Jij Bent

Spelletjes voor twee, om de beurt, elk op je eigen gsm: Regenwormen en Zeeslag. Er mogen uren of dagen tussen twee beurten zitten.

- `index.html`, `sw.js`: de app (GitHub Pages, een push naar `main` staat meteen live)
- `server/index.ts`: Supabase Edge Function `jij-bent` met de spelregels, de dobbelstenen en de pushmeldingen. De app stuurt de openbare sleutel van Supabase mee, en na de toegangscode ook een eigen geheime sleutel. Een wijziging moet je apart uitrollen.
- `server/supabase.sql`: de tabel, één keer uitvoeren

Testen: `node test/test.mjs`. Lokaal proberen: `node test/dev.mjs`, dan http://localhost:8772 met code 1234.
