const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {spawn}=require('node:child_process'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fusion-traffic-'));
const base='http://127.0.0.1:4863',id='12345000001',name='START01 / Idem / Detva',month=new Date().toISOString().slice(0,7);
const at=new Date(Date.now()-60000).toISOString(),date=at.slice(0,10),paid_at=new Date(Date.now()-10000).toISOString();
const write=(k,rows)=>fs.writeFileSync(path.join(dir,k+'.db'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
const email='metrics@qa.invalid',password='Test-'+Date.now();
write('users',[{_id:'qaOwner',email,password:require('bcryptjs').hashSync(password,4),name:'QA',active:true,is_admin:true,user_type:'admin'}]);
write('settings',[{_id:'qaTok',key:'meta_ads_token',value:'mock'}]);
const tag={web_site:'idem',web_version:2,web_vid:'browser1',web_code:'start01-idem-detva',web_source:'meta',web_medium:'paid_social',web_id:id,web_set:'111111',web_ad:'222222',web_click:at,at};
write('bookings',[{...tag,_id:'b1',user_id:'qaClient',class_name:'Zumba',class_location:'Detva',web_new:true,booking_date:date,created_at:at,attendance_status:'attended',status:'confirmed'}]);
write('funnel_events',[{...tag,_id:'e1',krok:'lp_view'},{...tag,_id:'e2',krok:'lp_view'},{...tag,_id:'e3',krok:'booking_ok',web_booking:'b1'}]);
write('invoices',[{_id:'i1',type:'invoice',user_id:'qaClient',number:'QA1',total:30,currency:'EUR',status:'paid',paid_at}]);
write('payments',[{_id:'p1',user_id:'qaClient',amount:30,currency:'EUR',status:'completed',paid_at}]);
let requested=false;
const serverSource=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
const parts=serverSource.slice(serverSource.indexOf('function metaTraffic('),serverSource.indexOf('const AD_SYNC_KEY='));
const {metaTraffic,trafficTotals}=require('node:vm').runInNewContext(parts+';({metaTraffic,trafficTotals})');
const zero=metaTraffic({clicks:'0',inline_link_clicks:'0',actions:[{action_type:'landing_page_view',value:'0'}]});
assert.deepEqual(Object.values(zero),[0,0,0]);
assert.deepEqual(Object.values(metaTraffic({clicks:'-1'})),[null,null,null]);
assert.equal(metaTraffic({actions:[{action_type:'link_click',value:'7'}]}).link_clicks,7);
const jan={...zero,month:'2026-01',link_clicks:3},feb={...zero,month:'2026-02',link_clicks:4};
assert.equal(trafficTotals([jan,feb]).link_clicks,7);
assert.equal(trafficTotals([jan,jan]).link_clicks,null);
assert.equal(trafficTotals([jan,{month:'2026-02'}]).link_clicks,null);
assert.equal(trafficTotals([]).landing_views,null);
const graph=http.createServer((req,res)=>{
 const u=new URL(req.url,base),k=u.pathname.split('/').pop();
 if(k==='insights')requested=u.searchParams.get('fields').includes('inline_link_clicks');
 const data={campaigns:[{id,name,effective_status:'ACTIVE'},{id:'12345000002',name:'START01 / Idem / Zvolen',effective_status:'ACTIVE'}],
 ads:[{id:'222222',campaign_id:id,creative:{url_tags:'utm_campaign=start01-idem-detva'}}],
 insights:[{campaign_id:id,campaign_name:name,date_start:month+'-01',spend:'10',clicks:'17',inline_link_clicks:'8',impressions:'100',actions:[{action_type:'link_click',value:'8'},{action_type:'landing_page_view',value:'5'},{action_type:'lead',value:'4'}]}]}[k]||[];
 res.setHeader('content-type','application/json');res.end(JSON.stringify({data}));
});
let child,browser;
(async()=>{
 await new Promise(ok=>graph.listen(4864,'127.0.0.1',ok));
 child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:'4863',DATA_DIR:dir,APP_URL:base,MAIL_CAPTURE:'1',RATE_LIMIT_OFF:'1',META_GRAPH_URL:'http://127.0.0.1:4864/',SESSION_SECRET:'qa-'+password},stdio:['ignore','ignore','pipe']});
 child.stderr.on('data',d=>{if(/Error|error/.test(String(d)))console.log(String(d).slice(0,180))});
 let cookie='';
 async function call(url,body){
  const res=await fetch(base+url,{method:body?'POST':'GET',headers:{cookie,'content-type':'application/json',origin:base},body:body?JSON.stringify(body):undefined});
  if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
  return res
 }
 for(let i=0;i<80;i++){try{await fetch(base+'/');break}catch{await new Promise(r=>setTimeout(r,150))}}
 assert.notEqual((await call('/api/admin/ads/overview')).status,200);
 assert.equal((await call('/api/login',{email,password})).status,200);
 for(let i=0;i<2;i++){const synced=await (await call('/api/admin/ads/sync',{})).json();assert.equal(synced.ok,true,JSON.stringify(synced))}
 assert(requested);
 const get=async m=>(await (await call('/api/admin/ads/overview?month='+m)).json()).rows.find(x=>x.campaign_id===id);
 for(const m of ['all',month]){const r=await get(m);assert.deepEqual([r.all_clicks,r.link_clicks,r.landing_views,r.spend],[17,8,5,10])}
 const overview=await (await call('/api/admin/ads/overview')).json();
 assert.equal(overview.waitingMeta[0].name,'START01 / Idem / Zvolen');
 const html=await (await call('/api/admin/porovnanie-webov')).text();
 const data=JSON.parse(html.split('const data=')[1].split(',q=s=>')[0]);
 const p=data.campaigns.find(x=>x.id===id);
 assert.deepEqual(p.errors,[]);assert.deepEqual([p.all_clicks,p.link_clicks,p.landing_views,p.views,p.booked,p.attended,p.paid,p.cac,p.roas],[17,8,5,1,1,1,1,10,3]);
 assert(data.campaigns.find(x=>x.city==='Zvolen'&&x.site==='idem').awaiting);
 console.log('PASS admin API, double sync, month, all traffic, unique browser, booking, attendance, payer, CAC, ROAS, pending');
 if(process.env.FUSION_UI_QA){
 browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await page.context().addCookies([{url:base,name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1)}]);
 await page.goto(base+'/api/admin/porovnanie-webov');
 for(const width of [390,1440]){
 await page.setViewportSize({width,height:820});
 await page.selectOption('#city','Detva',{timeout:4000});
 assert.equal(await page.locator('#results tr').count(),2);
 assert.deepEqual((await page.locator('#results tr').first().locator('td').allTextContents()).slice(2,9),['17','8','5','1','1','1','1']);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 assert.deepEqual(errors,[]);console.log('PASS Chrome mobile/desktop');
 await page.goto(base+'/admin',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>typeof mkKampaneVykresli==='function',null,{timeout:5000});
 const ui=await page.evaluate(a=>{
   MK._riadky=a.rows;MK.waitingMeta=a.waitingMeta;mkFilter='all';mkKampaneVykresli();
   return document.querySelector('#mkKampane').textContent;
 },overview);
 assert(ui.includes('Kliky na odkaz')&&ui.includes('Načítania webu')&&ui.includes('Zvolen')&&ui.includes('Detva'));
 console.log('PASS campaign table');
 }
})().catch(e=>{console.error(e.message.slice(0,320),e.stack.split('\n').at(-1));process.exitCode=1}).finally(async()=>{
 if(browser)await browser.close();graph.close();if(child&&child.exitCode==null){const exited=new Promise(ok=>child.once('exit',ok));child.kill();await exited}
 fs.rmSync(dir,{recursive:true,force:true});
});
