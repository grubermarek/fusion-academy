/**
 * Náhľad stránok darčekovej poukážky v prehliadači — izolovaná inštancia.
 *
 * Vlastná DB v temp priečinku, MAIL_CAPTURE=1 (nič neodíde), STRIPE_FAKE=1
 * (platba sa nevolá naozaj). Produkčných dát sa to nedotkne.
 *
 * Spustenie:  node qa/poukazka-nahlad.js        (Ctrl+C ukončí a DB zmaže)
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const bcrypt = require('bcryptjs');

const PORT = +process.env.NAHLAD_PORT || 4592;
const BASE = 'http://localhost:' + PORT;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-nahlad-pouk-'));

const hash = bcrypt.hashSync('Heslo123!', 10);
fs.writeFileSync(path.join(DATA, 'users.db'), [
  JSON.stringify({ _id:'nahladKlientka01', name:'Klara Nahlad', email:'nahlad.klientka@qa-biz.local',
    password:hash, user_type:'client', active:true, created_at:'2026-01-01', single_entries:0 }),
  JSON.stringify({ _id:'nahladAdmin00001', name:'Adam Admin', email:'nahlad.admin@qa-biz.local',
    password:hash, user_type:'admin', is_admin:true, active:true, created_at:'2026-01-01' }),
].join('\n') + '\n');

const srv = spawn(process.execPath, ['server.js'], {
  cwd: path.join(__dirname, '..'),
  env: { ...process.env, PORT:String(PORT), DATA_DIR:DATA, APP_URL:BASE,
         RATE_LIMIT_OFF:'1', MAIL_CAPTURE:'1', STRIPE_FAKE:'1', STRIPE_SECRET_KEY:'sk_test_nahlad' },
  stdio: ['ignore','ignore','pipe'],
});
srv.stderr.on('data', d => process.stderr.write(d));

(async () => {
  const t0 = Date.now();
  while(Date.now()-t0 < 120000){ try{ await fetch(BASE+'/'); break; }catch(e){ await new Promise(r=>setTimeout(r,800)); } }
  // Jedna zaplatená poukážka, nech sa dá pozrieť „hotovo", tlač aj uplatnenie
  const r = await fetch(BASE+'/api/poukazka/objednavka', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ buyer_name:'Peter Kupujuci', buyer_email:'nahlad.peter@qa-biz.local',
      recipient_name:'Klara Nahlad', recipient_email:'nahlad.klientka@qa-biz.local',
      message:'Veselé Vianoce! Nech sa ti tancuje celý rok. 💛' }) });
  const d = await r.json();
  await fetch(BASE+'/api/stripe/webhook', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ id:'evt_nahlad_'+Date.now(), type:'checkout.session.completed',
      data:{ object:{ id:'fake_pouk_'+d.kod, payment_status:'paid', amount_total:8000,
                      metadata:{ type:'poukazka', code:d.kod } } } }) });
  console.log('\nNÁHĽAD BEŽÍ — ' + BASE);
  console.log('  predaj:    ' + BASE + '/poukazka');
  console.log('  hotovo:    ' + BASE + '/poukazka/hotovo?kod=' + d.kod);
  console.log('  tlač:      ' + BASE + '/poukazka/tlac?kod=' + d.kod);
  console.log('  uplatnenie:' + BASE + '/uplatnit?kod=' + d.kod);
  console.log('  klientka:  nahlad.klientka@qa-biz.local / Heslo123!');
  console.log('  DB:        ' + DATA + '   (Ctrl+C = koniec a zmazanie)\n');
})();

const koniec = () => { try{ srv.kill(); }catch(e){} try{ fs.rmSync(DATA,{recursive:true,force:true}); }catch(e){} process.exit(0); };
process.on('SIGINT', koniec);
process.on('SIGTERM', koniec);
