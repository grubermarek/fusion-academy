// Isolated trial activation QA. Synthetic records only, mail capture takes precedence.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fusion-reminder-'));
const root=path.join(__dirname,'..'),base='http://127.0.0.1:4891',wait=ms=>new Promise(r=>setTimeout(r,ms));
const date=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
const ago=h=>new Date(Date.now()-h*3600000).toISOString();
const write=(k,rows)=>fs.writeFileSync(path.join(dir,k+'.db'),rows.map(x=>JSON.stringify(x)).join('\n')+'\n');
const password='QA-'+Date.now(),hash=require('bcryptjs').hashSync(password,4);
const people=['eligible','booked','recent','cancel','visited','optout','expired','paid','studio','recentCancel','admin','child','trainer','test','pastVisit','noTrial','oldReserved'];
const users=people.map(id=>({_id:id,name:'QA '+id,email:id+'@qa.example',password:hash,city:'Zvolen',active:true,user_type:id==='trainer'?'trainer':'client',
 created_at:ago(900),visit_count:id==='visited'?1:0,trial_used:true,free_class_used:true,trial_started_at:ago(id==='recent'?2:5),trial_ends_at:date(id==='expired'?-1:5),
 offers_optout:id==='optout',is_admin:id==='admin',is_child:id==='child',trial_converted_at:id==='paid'?ago(1):null}));
write('users',users);
write('memberships',users.filter(u=>u._id!=='noTrial').map(u=>({_id:'m'+u._id,user_id:u._id,plan_id:'bronze',status:'active',trial:true,price:0,created_at:u.trial_started_at,expires_at:u.trial_ends_at})));
const classes=['good','full','off','kids','late','other'].map((id,i)=>({_id:id,name:id==='kids'?'Zumba Kids':'Zumba',category:'Zumba',active:true,location:id==='other'?'Detva':'Zvolen',
 only_date:date(id==='late'?8:2),day_of_week:new Date(date(2)).getUTCDay(),time_start:'19:00',time_end:'20:00',capacity:id==='full'?1:30}));
write('classes',classes);
write('class_cancellations',[{_id:'off1',class_id:'off',date:date(2)}]);
write('bookings',['booked','cancel','studio','recentCancel','pastVisit','oldReserved'].map(id=>({_id:'b'+id,user_id:id,booking_date:date(id==='pastVisit'?-1:2),class_id:id==='booked'?'full':'other',
 status:({cancel:'cancelled',studio:'cancelled_studio',recentCancel:'cancelled',pastVisit:'attended'})[id]||'confirmed',cancelled_at:ago(id==='recentCancel'?1:4)})));
const hook=path.join(dir,'tick.cjs');
fs.writeFileSync(hook,"const original=global.setInterval;global.setInterval=(fn,ms,...a)=>original(fn,String(fn).includes('trialBookingTick()')?650:ms,...a)");
const child=spawn(process.execPath,['-r',hook,'server.js'],{cwd:root,env:{...process.env,PORT:'4891',DATA_DIR:dir,APP_URL:base,SESSION_SECRET:password,MAIL_CAPTURE:'1',MAIL_OFF:'1',RATE_LIMIT_OFF:'1'},stdio:['ignore','ignore','pipe']});
child.stderr.on('data',s=>{if(/trial booking reminder/.test(s))console.error(String(s).slice(0,180))});
let cookie='',browser;
async function api(url,body){
 const res=await fetch(base+url,{method:body?'POST':'GET',headers:{cookie,origin:base,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
 const d=await res.json();assert.equal(res.status,200,JSON.stringify(d.error||res.status));return d;
}
(async()=>{
 for(let i=0;i<120;i++){try{await fetch(base+'/');break}catch{await wait(150)}}
 await api('/api/login',{email:users[0].email,password});
 const d=await api('/api/first-class/suggestions');
 assert.equal(d.trial,true);
 assert.deepEqual(d.items.filter(x=>classes.some(c=>c._id===x.class_id)).map(x=>x.class_id),['good','other']);
 console.log('PASS valid trial, city, capacity, cancellations, kids, expiry');
 await wait(2400);
 const logs=new Map();
 for(const line of fs.readFileSync(path.join(dir,'mail_log.db'),'utf8').trim().split('\n').filter(Boolean)){
   const x=JSON.parse(line);if(x.template==='trial_booking_nudge')logs.set(x._id,x)
 }
 assert.deepEqual([...logs.values()].map(l=>l.to.split('@')[0]).sort(),['cancel','eligible','studio']);
 for(const x of logs.values())assert(x.html.includes('Vybrať hodinu')&&x.links.some(l=>l.endsWith('#firstClassHero')));
 console.log('PASS 17 profiles, 3 emails captured, zero duplicate sends');
 if(process.env.FUSION_UI_QA){
   browser=await require('playwright').chromium.launch({channel:'chrome',headless:true});
   const page=await browser.newPage({viewport:{width:375,height:820}});
   await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.context().addCookies([{url:base,name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1)}]);
   await page.goto(base+'/client-dashboard?vyber=hodina#firstClassHero',{waitUntil:'domcontentloaded'});
   const hero=page.locator('#firstClassHero');await hero.waitFor({timeout:8000});
   for(const width of [375,1440]){
     await page.setViewportSize({width,height:820});
     assert(await hero.evaluate(e=>e.scrollWidth<=e.clientWidth));
   }
   await page.setViewportSize({width:375,height:820});
   assert.equal(await hero.locator('select').inputValue(),'Zvolen');
   await hero.locator('button').first().click({timeout:4000});
   const result=page.waitForResponse(r=>r.url()===base+'/api/bookings',{timeout:5000});
   await page.locator('#bookModalConfirm').click({timeout:4000});
   const r=await result;
   assert.equal(r.request().postDataJSON().booking_date,date(2));
   assert.equal(r.status(),200,(await r.text()).slice(0,150));
   await hero.waitFor({state:'hidden',timeout:5000});
   assert.equal((await api('/api/first-class/suggestions')).eligible,false);
   assert.deepEqual(errors,[]);
   console.log('PASS Chrome mobile/desktop, exact date, booking stops reminder');
 }
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1}).finally(async()=>{
 if(browser)await browser.close();
 if(child.exitCode==null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}
 fs.rmSync(dir,{recursive:true,force:true});
});
