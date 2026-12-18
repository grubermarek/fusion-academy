/**
 * Prehľad celého reklamného účtu (9. 9. 2026).
 *
 * Marek: „stiahni mi štatistiky všetkých kampaní do appky a ukáž presné
 * výsledky… sprav v nich prehľad a nájdi, či nie sú niekde chyby alebo
 * možnosti zlepšenia."
 *
 * Appka dovtedy poznala len kampane, ku ktorým si niekto založil kartu —
 * 7 zo 130 v Meta účte. Zvyšok minutých peňazí nebol nikde vidieť.
 *
 * Stráži, že:
 *   · prehľad sčíta VŠETKY kampane z registra, nie len tie s kartou
 *   · prepínanie mesiacov ráta len riadky daného mesiaca
 *   · kampaň bez výdaja v danom mesiaci sa v ňom nezobrazí
 *   · CPC, CTR, CPM a cena za lead sedia na cent
 *   · mesačný rad páruje reklamu s tržbou appky a ROAS-om
 *   · diery sa pomenujú: koľko kampaní beží bez utm a koľko bez karty
 *   · servisná cesta je bez tokenu neviditeľná
 *
 * Spustenie:  node qa/reklama-prehlad.test.js
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const bcrypt = require('bcryptjs');

const PORT = 4594;
const BASE = 'http://localhost:' + PORT;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-qa-ads-'));
const TOKEN = 'qa-ads-token-123';

let passed = 0, failed = 0;
const ok = (n, c, note) => { if (c) { passed++; console.log('  ✅ ' + n); } else { failed++; console.log('  ❌ ' + n + (note ? ' — ' + note : '')); } };

async function j(url, opts) {
  const headers = { 'Content-Type': 'application/json', ...((opts && opts.headers) || {}) };
  const r = await fetch(BASE + url, { method: (opts && opts.method) || 'GET', headers, body: opts && opts.body ? JSON.stringify(opts.body) : undefined });
  let d = null; try { d = await r.json(); } catch (e) {}
  return { status: r.status, d };
}
const w = (f, rows) => fs.writeFileSync(path.join(DATA, f), rows.map(r => JSON.stringify(r)).join('\n') + '\n');

const TERAZ = new Date().toISOString().slice(0, 7);
// „Beží" sa posudzuje voči dnešku (útrata tento alebo minulý mesiac), takže kampaň,
// ktorá má bežať, musí mať posledný mesiac relatívny — s fixným mesiacom test časom zhnije.
const MINULY = (() => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();
(async () => {
  const hash = bcrypt.hashSync('Heslo123!', 10);

  w('users.db', [
    { _id: 'qaAdsAdmin00001', name: 'Marek Gruber', email: 'qa.ads.admin@qa-biz.local',
      password: hash, is_admin: true, user_type: 'admin', active: true, created_at: '2026-01-01' },
    { _id: 'qaAdsKlient0001', name: 'Klientka z reklamy', email: 'qa.ads.klient@qa-biz.local',
      user_type: 'client', active: true, created_at: '2026-10-01', utm_campaign: 'fa-qa-web' },
  ]);
  // tržba appky za október — proti nej sa v prehľade porovnáva reklama
  w('payments.db', [
    { _id: 'qaAdsPlatba0001', user_id: 'qaAdsKlient0001', amount: 100, status: 'completed',
      method: 'card', created_at: '2026-10-15T10:00:00.000Z' },
  ]);

  // register kampaní: dve s kartou, jedna doboostovaná bez karty a bez utm
  w('ad_campaigns.db', [
    { _id: 'qaAdsC1', platform: 'meta', campaign_id: '111', name: 'FA — Zumba Web',
      status: 'PAUSED', objective: 'OUTCOME_TRAFFIC', created: '2026-09-27',
      first_month: '2026-09', last_month: '2026-10', ma_utm: true },
    { _id: 'qaAdsC2', platform: 'meta', campaign_id: '222', name: 'FA — Zumba Leady',
      status: 'ACTIVE', objective: 'OUTCOME_LEADS', created: '2026-06-14',
      first_month: '2026-10', last_month: MINULY, ma_utm: true },
    { _id: 'qaAdsC3', platform: 'meta', campaign_id: '333', name: 'Príspevok: „Tancuj s nami"',
      status: 'ACTIVE', objective: 'OUTCOME_ENGAGEMENT', created: '2026-09-01',
      first_month: '2026-09', last_month: '2026-09', ma_utm: false },
    // beží teraz, bez utm aj bez karty — nesmie sa skryť, je to chyba na opravu
    { _id: 'qaAdsC5', platform: 'meta', campaign_id: '555', name: 'Nová kampaň bez merania',
      status: 'ACTIVE', objective: 'OUTCOME_TRAFFIC', created: TERAZ + '-01',
      first_month: TERAZ, last_month: TERAZ, ma_utm: false },
    // tento mesiac minuli, ale už nebežia (pozastavený príspevok, kampaň po konci) — skryť
    { _id: 'qaAdsC6', platform: 'meta', campaign_id: '666', name: 'Príspevok: „DETVA, V SOBOTU"',
      status: 'PAUSED', objective: 'OUTCOME_ENGAGEMENT', created: TERAZ + '-01',
      first_month: TERAZ, last_month: TERAZ, ma_utm: null },
    { _id: 'qaAdsC7', platform: 'meta', campaign_id: '777', name: 'Skončený nábor',
      status: 'ACTIVE', objective: 'OUTCOME_TRAFFIC', created: TERAZ + '-01', stop: '2026-01-01T00:00:00+0100',
      first_month: TERAZ, last_month: TERAZ, ma_utm: false },
  ]);
  // mesačné čísla
  w('ad_stats.db', [
    { _id: 'qaAdsS1', platform: 'meta', campaign_id: '111', campaign_name: 'FA — Zumba Web',
      month: '2026-09', spend: 100, impressions: 50000, clicks: 1000, reach: 20000, leads: 0 },
    { _id: 'qaAdsS2', platform: 'meta', campaign_id: '111', campaign_name: 'FA — Zumba Web',
      month: '2026-10', spend: 50, impressions: 20000, clicks: 500, reach: 9000, leads: 0 },
    { _id: 'qaAdsS3', platform: 'meta', campaign_id: '222', campaign_name: 'FA — Zumba Leady',
      month: '2026-10', spend: 150, impressions: 30000, clicks: 750, reach: 12000, leads: 30 },
    { _id: 'qaAdsS4', platform: 'meta', campaign_id: '333', campaign_name: 'Príspevok: „Tancuj s nami"',
      month: '2026-09', spend: 80, impressions: 40000, clicks: 400, reach: 15000, leads: 0 },
    // kampaň, ktorá už bola v Mete zmazaná — v registri nie je, peniaze minula
    { _id: 'qaAdsS5', platform: 'meta', campaign_id: '444', campaign_name: 'Zmazaná kampaň',
      month: '2026-09', spend: 20, impressions: 5000, clicks: 100, reach: 3000, leads: 0 },
    { _id: 'qaAdsS6', platform: 'meta', campaign_id: '555', campaign_name: 'Nová kampaň bez merania',
      month: TERAZ, spend: 30, impressions: 10000, clicks: 300, reach: 4000, leads: 0 },
    { _id: 'qaAdsS7', platform: 'meta', campaign_id: '666', campaign_name: 'Príspevok: „DETVA, V SOBOTU"',
      month: TERAZ, spend: 12, impressions: 3000, clicks: 50, reach: 2000, leads: 0 },
    { _id: 'qaAdsS8', platform: 'meta', campaign_id: '777', campaign_name: 'Skončený nábor',
      month: TERAZ, spend: 8, impressions: 2000, clicks: 40, reach: 1500, leads: 0 },
  ]);
  // karty existujú len pre prvé dve kampane
  w('campaigns.db', [
    { _id: 'qaAdsK1', name: 'QA — karta Web', platform: 'facebook',
      meta_campaign_id: '111', date_from: '2026-09-27', spend: 150, created_at: '2026-09-27' },
    { _id: 'qaAdsK2', name: 'QA — karta Leady', platform: 'facebook',
      meta_campaign_id: '222', date_from: '2026-06-14', spend: 150, created_at: '2026-06-14' },
  ]);

  console.log('PREHĽAD REKLAMY\n');

  const srv = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, APP_URL: BASE,
      RATE_LIMIT_OFF: '1', MAIL_CAPTURE: '1', IMPORT_TOKEN: TOKEN },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let chyba = ''; srv.stderr.on('data', d => { chyba += d; });
  const t0 = Date.now(); let zije = false;
  while (Date.now() - t0 < 180000) { try { await fetch(BASE + '/'); zije = true; break; } catch (e) { await new Promise(r => setTimeout(r, 1000)); } }
  if (!zije) { console.log('  ❌ server nenabehol'); console.log(chyba.slice(0, 1200)); process.exit(1); }
  await new Promise(r => setTimeout(r, 9000));

  const T = { 'x-import-token': TOKEN };

  try {
    console.log('1) Servisná cesta:');
    ok('bez tokenu 404', (await j('/api/service/ads-overview')).status === 404);
    ok('so zlým tokenom 404', (await j('/api/service/ads-overview', { headers: { 'x-import-token': 'zle' } })).status === 404);

    console.log('\n2) Celá história:');
    const all = (await j('/api/service/ads-overview?month=all', { headers: T })).d;
    ok('prehľad prišiel', all && all.ok, JSON.stringify(all).slice(0, 200));
    // Marek 16. 9.: staré kampane bez merania preč zo zoznamu a štatistík, útrata ostáva
    ok('v zozname sú merané a bežiaca kampaň (3), staré nemerané nie', all.rows.length === 3 && !all.rows.some(r => ['333', '444'].includes(r.campaign_id)), all.rows.map(r => r.campaign_id).join(','));
    ok('minuté = 450 € (vrátane skrytých a zmazanej)', all.totals.spend === 450, String(all.totals.spend));
    ok('nemerané: 4 kampane za 120 € (aj pozastavený príspevok a skončený nábor)', all.totals.nemerane && all.totals.nemerane.kampani === 4 && all.totals.nemerane.spend === 120, JSON.stringify(all.totals.nemerane));
    ok('bežia len aktívne kampane bez uplynutého konca (leady + nová), nie pozastavený príspevok ani skončený nábor', all.totals.zive === 2 && !all.rows.some(r => ['666', '777'].includes(r.campaign_id)), String(all.totals.zive));
    // Zoznam v admine sa triedi na bežiace a ukončené podľa tohto príznaku — stav z Mety
    // na to nestačí (doboostovaný príspevok ostane „ACTIVE" navždy).
    ok('každý riadok nesie príznak, či beží', all.rows.every(r => 'ziva' in r) && all.rows.filter(r => r.ziva).length === all.totals.zive, all.rows.map(r => r.campaign_id + ':' + r.ziva).join(','));
    ok('ACTIVE v Mete ešte neznamená, že beží', all.rows.concat(all.skryte_riadky || []).some(r => r.status === 'ACTIVE' && !r.ziva));
    ok('nemerané kampane sa dajú pozrieť zvlášť', Array.isArray(all.skryte_riadky) && all.skryte_riadky.length === all.totals.nemerane.kampani && all.skryte_riadky.every(r => r.nemerana === true), String((all.skryte_riadky || []).length));
    ok('útrata plne meraných kampaní 300 €', all.totals.spend_zoznam === 300, String(all.totals.spend_zoznam));
    ok('kliky len z plne meraných kampaní = 2 250', all.totals.clicks === 2250, String(all.totals.clicks));
    ok('CPC sedí (300/2250)', all.totals.cpc === 0.13, String(all.totals.cpc));
    ok('CTR sedí (2250/100000)', all.totals.ctr === 2.25, String(all.totals.ctr));
    ok('CPM sedí (300/100000)', all.totals.cpm === 3, String(all.totals.cpm));
    ok('cena za lead sa ráta len z leadovej kampane (150/30)', all.totals.cpl === 5, String(all.totals.cpl));
    ok('zoradené od najdrahšej', all.rows[0].spend >= all.rows[1].spend && all.rows[1].spend >= all.rows[2].spend,
      all.rows.map(r=>r.spend).join(' > '));

    console.log('\n3) Diery, ktoré treba dolepiť:');
    ok('bežiaca kampaň bez utm ostáva viditeľná a hlásená', all.diery.bez_utm === 1 && all.diery.bez_utm_spend === 30, JSON.stringify(all.diery));
    ok('bez karty je len bežiaca kampaň', all.diery.bez_karty === 1, String(all.diery.bez_karty));
    ok('karta sa priradila správne',
      (all.rows.find(r => r.campaign_id === '111') || {}).karta === 'QA — karta Web');

    console.log('\n4) Mesačný rad:');
    const jul = all.rad.find(r => r.month === '2026-09');
    const aug = all.rad.find(r => r.month === '2026-10');
    ok('september: 200 € reklamy (z toho 100 € nemerané)', jul && jul.spend === 200 && jul.nemerane === 100, jul && JSON.stringify(jul));
    ok('september: kliky len z meranej kampane (1 000)', jul && jul.clicks === 1000, jul && String(jul.clicks));
    ok('október: 200 € reklamy', aug && aug.spend === 200, aug && String(aug.spend));
    ok('október pozná tržbu appky 100 €', aug && aug.revenue === 100, aug && String(aug.revenue));
    ok('a ROAS 0,5× (prerobené)', aug && aug.roas === 0.5, aug && String(aug.roas));
    ok('september bez tržby má ROAS 0', jul && jul.roas === 0, jul && String(jul.roas));

    console.log('\n5) Prepnutie na mesiac:');
    const m8 = (await j('/api/service/ads-overview?month=2026-10', { headers: T })).d;
    ok('október má len 2 kampane', m8.rows.length === 2, 'rows=' + m8.rows.length);
    ok('minuté v októbri = 200 €', m8.totals.spend === 200, String(m8.totals.spend));
    ok('doboostovaný príspevok zo septembra tam nie je', !m8.rows.some(r => r.campaign_id === '333'));
    ok('v októbri nič nemerané', m8.totals.nemerane.kampani === 0 && m8.totals.spend_zoznam === 200, JSON.stringify(m8.totals));
    const m7 = (await j('/api/service/ads-overview?month=2026-09', { headers: T })).d;
    ok('september: minuté 200 €, v zozname len Zumba Web', m7.totals.spend === 200 && m7.rows.length === 1 && m7.totals.nemerane.spend === 100, JSON.stringify({ s: m7.totals.spend, n: m7.rows.length, x: m7.totals.nemerane }));
    ok('v októbri už žiadna kampaň bez utm nebeží', m8.diery.bez_utm === 0, String(m8.diery.bez_utm));
    ok('tržba za október je 100 €', m8.totals.revenue === 100, String(m8.totals.revenue));
    ok('ROAS októbra 0,5×', m8.totals.roas === 0.5, String(m8.totals.roas));
    ok('ponuka mesiacov obsahuje september aj október',
      m8.mesiace_k_dispozicii.includes('2026-09') && m8.mesiace_k_dispozicii.includes('2026-10'),
      JSON.stringify(m8.mesiace_k_dispozicii));

    console.log('\n6) Mesiac bez výdaja:');
    const m9 = (await j('/api/service/ads-overview?month=2026-01', { headers: T })).d;
    ok('prázdny mesiac nespadne', m9 && m9.ok);
    ok('a nemá žiadne kampane', m9.rows.length === 0);
    ok('ani minuté peniaze', m9.totals.spend === 0);
  } catch (e) {
    failed++; console.log('  ❌ výnimka: ' + e.message);
  } finally {
    srv.kill();
    fs.rmSync(DATA, { recursive: true, force: true });
    console.log('\nPREHĽAD REKLAMY: ' + passed + ' OK / ' + failed + ' chýb');
    if (failed && chyba) console.log(chyba.slice(-700));
    setTimeout(() => process.exit(failed ? 1 : 0), 400);
  }
})();
