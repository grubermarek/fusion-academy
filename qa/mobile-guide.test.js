// Regression: execute the shipped UI functions against synthetic reservations, with no network or user data.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..','public',f),'utf8').replace(/\r/g,'');
const dash=read('client-dashboard.html');
function extract(name){
 const i=dash.indexOf('async function '+name+'(');
 assert.ok(i>=0);return dash.slice(i,dash.indexOf('\n}',i)+2)
}
const row=(status,day='19')=>({_id:'sample',status,booking_date:'2099-12-'+day,class_time_start:'19:00',class_name:'Hodina '+day});
function context(){
 const elements={bookingHero:{style:{}},faNotice:{},bookingsList:{}};
 const ctx={_me:{name:'Demo',id:'u'},document:{getElementById:k=>elements[k]},window:{},escHtml:v=>v||'',skFullDate:v=>v,fa2Relative:()=>'',renderBookings:rows=>{ctx.active=rows},api:async()=>({items:[]})};
 vm.runInNewContext('let bookingRevision=0;\n'+extract('loadBookingHero')+'\n'+extract('loadMyBookings'),ctx);
 return {ctx,...elements}
}
test('Only confirmed sessions appear as reserved and changes are visible',async()=>{
 const {ctx,bookingHero,faNotice}=context();
 const all=[row('cancelled_studio'),{...row('confirmed','20'),instructor_changed:true,instructor:'Beáta',is_child_booking:true,child_name:'Ema'}];
 ctx.api=async url=>url==='/api/my-bookings'?all:{items:[]};
 await ctx.loadMyBookings();
 assert.match(faNotice.innerHTML,/Hodina 19/);
 assert.doesNotMatch(bookingHero.innerHTML,/Hodina 19/);
 for(const s of ['Hodina 20','Ema','Beáta','REZERVOVANÉ'])assert.ok(bookingHero.innerHTML.includes(s));
 all.pop();await ctx.loadMyBookings();assert.equal(bookingHero.style.display,'none')
});
test('Stale responses cannot bring back a cancelled reservation',async()=>{
 const {ctx,bookingHero,faNotice}=context();
 let resolve;ctx.api=()=>new Promise(r=>resolve=r);
 const pending=ctx.loadMyBookings();ctx.api=async()=>[row('cancelled_studio')];
 await ctx.loadMyBookings();resolve([row('confirmed')]);await pending;
 assert.equal(bookingHero.style.display,'none');assert.equal(faNotice.hidden,false);
 ctx.api=async()=>null;await ctx.loadMyBookings();assert.match(faNotice.innerHTML,/nepodarilo/)
});
test('Non-active, expired and unknown states stay off the card',async()=>{
 const {ctx,bookingHero}=context();
 for(const s of ['cancelled_studio','cancelled','no_show','attended','pending',undefined]){
 await ctx.loadBookingHero(ctx._me,[row(s),{...row('confirmed'),booking_date:'2010-10-10'}],0);
 assert.equal(bookingHero.style.display,'none')}
});
test('Only the last QR selection can publish a code',async()=>{
 const el={qrModalCanvas:{replaceChildren(){this.code=null}},qrModalName:{},qrModal:{style:{}}};
 const QRCode=function(c,v){c.code=v.text};QRCode.CorrectLevel={H:1};
 let resolve;
 const ctx={document:{getElementById:k=>el[k]},QRCode,selectQRPerson(){},innerWidth:375,innerHeight:812,api:()=>new Promise(r=>resolve=r),_me:{id:'p'},_myQrData:{name:'Mama',qr_data:'FA:p'}};
 vm.runInNewContext('let qrRevision=0;\n'+extract('displayPersonQR'),ctx);
 const slow=ctx.displayPersonQR('d','Dieťa');await ctx.displayPersonQR('','Mama');
 resolve({name:'Dieťa',qr_data:'FA:d'});await slow;
 assert.equal(el.qrModalName.textContent,'Mama');assert.equal(el.qrModalCanvas.code,'FA:p');
 ctx.api=async()=>({name:'Mama',qr_data:'FA:p'});await ctx.displayPersonQR('d','Dieťa');
 assert.equal(el.qrModalCanvas.hidden,true);assert.equal(el.qrModalCanvas.code,null)
});
test('Staff can switch roles directly from the simple dock, clients keep four buttons',()=>{
 const guide=read('fa-guide.js');
 const code=guide.slice(guide.indexOf('function addRoleSwitch()'),guide.indexOf('document.body.append(nav);'));
 for(const staff of [false,true]){
  let opened;
  const nav={children:[1,2,3,4],classList:{add(){}},append(b){this.children.push(b)}};
  const document={createElement:()=>({setAttribute(){},append(s){this.label=s}})};
  vm.runInNewContext(code,{staff,nav,document,id:()=>({querySelector:()=>null}),open:k=>{opened=k}});
  assert.equal(nav.children.length,staff?5:4);
  if(staff){
   const btn=nav.children[4];assert.equal(btn.label,'Prepnúť');
   btn.onclick();assert.equal(opened,'roles');
  }
 }
});
test('Only active admins and trainers have work menus and stale sessions fail closed',()=>{
 const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
 const ctx={};
 vm.runInNewContext(server.slice(server.indexOf('function workMenus('),server.indexOf('function dashUrlFor(')),ctx);
 for(const [u,admin,trainer] of [
   [{is_admin:true},true,true],[{user_type:'trainer'},false,true],
   [{user_type:'manager'},false,false],[{user_type:'admin'},false,false],
   [{is_assistant:true,user_type:'trainer'},false,false],[{user_type:'client'},false,false],
   [{is_admin:true,active:false},false,false],[{is_admin:true,is_child:true},false,false],
   [{is_admin:'false'},false,false],[null,false,false]
 ]){
   assert.equal(ctx.workMenus(u).admin,admin);assert.equal(ctx.workMenus(u).trainer,trainer);
 }
 assert.equal(ctx.currentSession({session:{sv:0}},{sess_ver:1}),false);
 assert.equal(ctx.currentSession({session:{}},{active:false}),false);
 assert.equal(ctx.currentSession({session:{sv:1}},{sess_ver:1}),true);
});
test('Navigation targets exist and never point at demo files',()=>{
 const guide=read('fa-guide.js');const code=guide.slice(guide.indexOf('const groups='),guide.indexOf('if(catalog.length'));
 const ctx={document:{getElementById:()=>null},me:{id:'a'},location:{pathname:'/'},window:{}};
 vm.runInNewContext('(function(){'+code+';return {routes,catalog}})()',ctx);
 const {routes,catalog}=vm.runInNewContext('(function(){'+code+';return {routes,catalog}})()',ctx);
 assert.equal(routes.length,catalog.length);assert.equal(routes.length,55);
 for(const t of routes){if(t[0]==='#')assert.ok(dash.includes('id="'+t.slice(1)+'"'),t);assert.doesNotMatch(t,/navrh\.html|file:|localhost/)}
});
