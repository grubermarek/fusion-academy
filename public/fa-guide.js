// Progressive enhancement. The original controls remain available as a fallback.
window.faGuide=function(me,legacy){
'use strict';
'use strict';
// Skupina, názov, čo sa dá urobiť, slová pri hľadaní, súčasné miesto, cieľ ukážky
const groups={
 'hodiny':['Rozvrh','Hodiny a termíny'],
 'ucet':['Moje','Vstupy a účet'],
 'obchod':['Moje','Obchod'],
 'klub':['Klub','Komunita a odmeny'],
 'extra':['Klub','Výhody a spolupráca'],
 'profil':['Moje','Profil a nastavenia'],
 'pomoc':['Pomoc','Pomoc a kontakt']
};
const catalog=[
['hodiny','Rozvrh a rezervácia','Vyber mesto, pozri si trénera, čas a voľné miesta. Rezerváciu potvrdíš v ďalšom kroku.','kedy kde termín prihlásiť cvičenie tanec hodina zumba zajtra obsadenosť','Domov → Zarezervovať hodinu, /schedule','schedule'],
['hodiny','Moje rezervácie','Tu nájdeš aktívne, zmenené aj zrušené termíny. Pri každom vidíš, komu patrí.','čo mám objednané kedy idem náhrada zrušiť odhlásiť nemôžem prísť zmena presun preložiť','Moje aktívne rezervácie, Rodina','bookings'],
['hodiny','Ukázať QR kód','Pri vstupe otvor svoj kód. Ak ideš s dieťaťom, prepni na jeho meno.','vstupenku vstupný lístok kiosk čítačka dochádzka check in sken skenovať vstup do sály','Môj QR Check-in, Rodina','qr'],
['hodiny','Kde je sála?','V detaile termínu nájdeš adresu sály aj čas začiatku.','mapa cesta adresa kde pripraviť tenisky','Karta rezervácie, e-mail','detail'],
['hodiny','Zrušenie alebo náhradná hodina','V rezerváciách otvor konkrétnu hodinu. Skontroluj pravidlá vrátenia vstupu a potom zvoľ náhradu alebo zrušenie.','zrušili mi hodinu chorá nestíham nemôžem ísť vrátiť presun zmena termínu storno','Moje rezervácie, História konta','bookings'],
['hodiny','Kedy sa hodina koná','Počet prihlásených porovnaj s potrebným minimom. Tvoje miesto a potvrdenie konania sú dve samostatné veci.','minimum dosť ľudí plná platí ešte koná sa kapacita','Zoznam hodín → Prihlásených','schedule'],
['hodiny','Tréner a prihlásení','Pri hodine nájdeš aktuálneho trénera a dostupné profily prihlásených. Súkromné profily ostanú skryté.','kto vedie cvičí trénerka náhradná záskok Beátka Marek','Karta hodiny, detail rezervácie','detail'],
['hodiny','Záznamy a online hodiny','V časti Online si vyber nahrávku. Živé vysielanie sa zobrazí len vtedy, keď je vypísané. Prístup závisí od balíka.','video live doma prehrávanie tréning online hodina','Rýchle akcie → /online'],
['hodiny','Súkromná hodina','Vyber trénera, skontroluj cenu, voľné termíny a podmienky zrušenia. Potom rezervuj tréning pre seba.','individuálna lekcia jeden na jedného osobný tréner','Obchod → Súkromné, karta Súkromné hodiny'],
['ucet','Permanentka a členstvo','Pozri si zostatok vstupov, platnosť, bezplatné hodiny aj dátum najbližšej platby.','koľko mi zostáva ešte mám vstupov vstupy kúpiť predĺžiť skúška balík do kedy platí','Stav členstva, karta vstupov','pass'],
['ucet','Obnova a platby','Tu zistíš dátum a sumu nasledujúcej platby. Obnovu vypneš v detaile členstva po potvrdení.','nechcem platiť strhli peniaze odber automatické predplatné stop zrušiť členstvo kartu','Automatický odber → zrušiť','renew'],
['ucet','História konta','Skontroluj, kedy si použila vstup a čo sa vrátilo po zrušení hodiny.','kde je vstup vrátili mi peniaze kompenzácia chýba odpočítalo permanentka','/historia, Profil → História konta','ledger'],
['ucet','Moja história','Prezri si absolvované hodiny, podujatia a členstvá podľa obdobia.','dochádzka koľkokrát cvičila návštevy prehľad minulé','Verejný profil → Moja história'],
['ucet','Rodina a deti','Otvor profil dieťaťa, pozri jeho termín, členstvo a QR kód. Rodič spravuje aj skupinu, pridanie a odobratie dieťaťa.','dcéra syn detský detská škôlka Zumba Kids zaplatiť krúžok rodič','Moja rodina → prehľad týždňa','family'],
['ucet','Kredit a zárobky','Rozlíš zostatok na nákup od celkových zárobkov. V detaile sú pohyby, darovanie a žiadosť o výplatu podľa podmienok.','peniaze zostatok suma provízia výber vyplatiť výplata odmeny história','Odmeny za odporúčanie → Môj kredit'],
['ucet','Darovať kredit','Na profile príjemcu vyber darovanie kreditu. Pred potvrdením skontroluj meno aj sumu.','poslať kredit prevod darček','Profil, Odmeny za odporúčanie'],
['ucet','Moje vstupenky','Po kúpe podujatia nájdeš lístok a údaje o akcii tu.','event koncert párty akcia lístky','Moje vstupenky'],
['ucet','Moje nákupy','Vyhľadaj objednávku, skontroluj jej stav a dostupné doklady.','faktúra objednávky doklad zaplatené čo som kúpila','Obchod → Nákupy'],
['obchod','Kúpiť členstvo','Porovnaj programy Bronze, Silver a Gold vrátane ceny a podmienok obnovy.','mesačné neobmedzené permanentka cena','Obchod → Členstvá'],
['obchod','Jednorazové vstupy a permanentky','Vyber si jednu hodinu alebo balík. Pred nákupom skontroluj aj zostávajúce a darované vstupy.','lístok karta desať vstupov na mieste jednorazový kúpiť permanentku','Obchod → Vstupy'],
['obchod','Podujatia a vstupenky','V ponuke podujatí otvor konkrétny termín a pozri si cenu aj dostupnosť. Zakúpené lístky nájdeš v Moje.','akcie eventy lístky party','Obchod → Eventy'],
['obchod','Oblečenie a doplnky','Vyber veľkosť, farbu a množstvo. Objednávku skontroluješ v košíku.','merch e-shop tielko tričko taška','Obchod → Merch'],
['obchod','Košík a objednávka','Pred zaplatením skontroluj položky, cenu, uplatnené zľavy a spôsob úhrady.','platba kupón nákup zaplatiť','Obchod → Košík'],
['obchod','Darčekové poukážky','Prečítaj si podmienky konkrétnej poukážky. Pri dostupnej ponuke ju nájdeš v Obchode.','voucher darček darovať poukaz','Poukážka, iba pri dostupnej ponuke'],
['klub','Pozvať kamarátku','Vytvor si osobnú pozvánku a sleduj, či kamarátka prišla alebo si kúpila členstvo.','kamoška kamošku kamošky kamarátku priateľku poslať pozvánka odkaz privediem odporučiť','Tvoj kruh, Profil, Odmeny','invite'],
['klub','Tvoj kruh a odporúčania','Pozri si pozvané kamarátky a stav odmien za účasť aj členstvo.','štruktúra body odporúčací link pozvanie','Tvoj kruh, Odmeny za odporúčanie'],
['klub','Komunita a skupiny','Vyber kanál a čítaj alebo pridávaj príspevky. Súkromné skupiny vidia len oprávnené účty.','chat príspevok diskusia napísať','/community'],
['klub','Správy','Vyhľadaj kontakt a otvor súkromnú konverzáciu. Nové správy sú dostupné aj z hornej lišty.','chat napísať dm správa','Ikona správy, Komunita'],
['klub','Priatelia','Vyhľadaj meno, navštív profil, pridaj priateľku alebo vybav žiadosť.','nájsť človeka známi sledovať','Priatelia a profil, verejný profil'],
['klub','Denná odmena','Otvor koleso a skontroluj, či dnes môžeš zatočiť. Nájdeš tu aj pravidlá a svoju sériu.','koleso zatočiť výhra séria','Denná odmena'],
['klub','Denný hlavolam','Otvor dnešnú hru a pozri si jej pravidlá a body.','hra kvíz slová rytmus puzzle','/hlavolam'],
['klub','Body a odznaky','Pozri si, za čo si získala body, svoju vernostnú úroveň a ďalší cieľ.','návštevy odmeny vernosť koľko bodov','Vernosť a profil'],
['klub','Klientka mesiaca a výzvy','Otvor mesačné alebo ročné poradie, pravidlá, ceny a detail svojich bodov.','rebríček súťaž výsledky hlasovanie','Klientka mesiaca, súťaže'],
['klub','Narodeniny a meniny','Pozri, kto dnes oslavuje, a pošli blahoželanie.','gratulovať oslávenci','Komunita → Dnes oslavujú'],
['extra','Fusion X','Otvor zoznam partnerov a podmienky zľavy podľa svojho členstva.','partnerská zľava výhody','/fusion-x'],
['extra','Výhody Silver a Gold','Porovnaj výhody dostupné v tvojom balíku a tie, ktoré sa dajú odomknúť.','čo mám v cene prémiové výhody','Odomkni viac'],
['extra','Analýza tela a Fit premena','Podľa prístupu tu nájdeš svoje merania a priebeh programu. Výsledky patria len do súkromnej časti.','tanita fitday meranie metabolická','Analýza tela, Fit premena'],
['extra','Jedálny plán','Otvor jedálniček na mieru alebo skontroluj, aký balík ho obsahuje.','jedlo strava jedálniček recept','Rýchle akcie, Jedálniček'],
['extra','Ambasádorská sekcia','Pozri si sieť odporúčaní, úrovne a školenie. Správa partnerov ostane dostupná podľa roly.','mlm štruktúra línie provízie partner školenie','/ambasador, /dashboard, /skolenie'],
['extra','Venčeky','Otvor školu, skupinu a súvisiace termíny podľa priradenej roly.','žiak kurz škola tanečná','/vencek'],
['extra','Prenájom sály','Pozri si možnosti prenájmu sály v Detve a pošli dopyt.','oslava prenajať sálu','Sála a spolupráca'],
['extra','Staň sa trénerom','Pozri si možnosti spolupráce s tanečnou školou.','kariéra trénerka práca školenie','Sála a spolupráca'],
['extra','Podpora trénera','Na profile oprávneného trénera sa dá prispieť. Tréner spravuje cieľ na svojom profile.','tip pre trénera prepitné príspevok','Verejný profil trénera'],
['profil','Môj verejný profil','Pozri, čo o tebe vidia iní, uprav fotku, pozadie a prečítaj si komentáre.','avatar fotografia lajky','/u/… → Profil'],
['profil','Osobné údaje a súkromie','Uprav kontakty, dátum narodenia a viditeľnosť profilu. Citlivé údaje nepatria na verejný profil.','meno e-mail heslo anonym anonymita nastavenia číslo','Profil → Nastavenia'],
['profil','Notifikácie','Pozri zmeny hodín a oznamy. Tu nájdeš aj možnosť označiť ich za prečítané.','zvonček upozornenia nové správy','Horná lišta → Notifikácie','alerts'],
['profil','Ponuky e-mailom','Spravuj odber zľavových ponúk samostatne od potvrdení rezervácií.','odhlásiť newsletter marketing súhlas','Zľavové ponuky e-mailom'],
['profil','Vzhľad a jazyk','Vyber si tému Klasik alebo Aurora a dostupný jazyk aplikácie.','svetlý tmavý zmeniť farbu','Prepínač vzhľadu a jazyk'],
['profil','Prepnúť pracovnú rolu','Dostupné účty prepínajú osobný, trénerský, asistentský a firemný pohľad. Návrat musí byť vždy na rovnakom mieste.','tréner admin firma asistent správca','Spodná lišta → Prepnúť','roles'],
['profil','Odhlásiť sa','Na zdieľanom zariadení ukonči prihlásenie v spodnej časti nastavení.','koniec účtu odhlásenie','Horná lišta → Odhlásiť'],
['pomoc','Ako používať appku','Vyskúšaj si na príklade, kde nájdeš rezerváciu, vstup alebo pozvánku.','návod pomoc začiatočníčka tipy','Uvítací sprievodca','guide'],
['pomoc','Podpora a nahlásenie chyby','Otvor svoju požiadavku alebo pošli novú otázku. Pre tím zobraz aj počet otvorených prípadov.','niečo nefunguje problém s platbou reklamácia otázka ticket','/support','support'],
['pomoc','Kontakt na školu','Ak potrebuješ pomoc pred hodinou, otvor kontakt a vyber správu alebo telefonát.','zavolať telefón Beátka Marek kontakt','Potrebuješ pomôcť?','contact'],
['pomoc','Spätná väzba','Po hodine môžeš škole poslať súkromnú spätnú väzbu alebo sa rozhodnúť pre verejnú recenziu.','recenzia hodnotenie spokojnosť','Karta hodnotenia a recenzia'],
['hodiny','Pridať do kalendára','V detaile termínu si ulož hodinu do kalendára. Ak sa čas zmení, skontroluj si aj uloženú udalosť.','pripomienka uložiť kalendár upozorniť','Detail termínu, e-mail','calendar']
];

const id=x=>document.getElementById(x);
if(!me?.id||id('faSimple'))return;
const staff=!!id('fa-switch'),here=location.pathname==='/client-dashboard'&&id('dashMain');
const profile='/u/'+encodeURIComponent(me.id);
const routes=[
 '#bookSection','#bookingsList','!qr','#bookingsList','#bookingsList','#bookSection','#bookingsList','/online','/obchod?tab=sukromne',
 '#membershipCard','#membershipCard','/historia',profile,'#familyList','#referralSection','#referralSection','#myTickets','/obchod?tab=nakupy',
 '/obchod?tab=clenstva','/obchod?tab=vstupy','/obchod?tab=eventy','/obchod?tab=merch','/obchod','/poukazka',
 '#referralSection','#kamoskaBanner','/community','/community','#friendsCard','#spinToggle','/hlavolam','#loyaltyBadge','#spotlight','#spotlight',
 '/fusion-x','#unlockCards','/body-analysis','https://latindancefusion.art/jedalnicek','/ambasador','/vencek','#webCard','#webCard',profile,
 profile,profile,'!alerts','#offersPref','!theme','!roles','!logout','!guide','/support','#supportContacts','#fbCard','#bookingsList'
];
if(catalog.length!==routes.length)return;
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const can=i=>i===48?staff:i===39?!!(me.venceky_class_id||me.venceky_role||me.is_admin||me.user_type==='trainer'):i===38?!!(me.is_admin||['manager','partner'].includes(me.user_type)):true;
const theme=document.createElement('style');theme.textContent=`#faSimple{display:none}
body.fa-easy #fa-dock{display:none}
body.fa-easy #faSimple{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,520px);box-sizing:border-box;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));z-index:598;background:#1e1917;padding:6px 6px calc(7px + env(safe-area-inset-bottom));box-shadow:0 -4px 18px #0003;border:1px solid #ffffff22;border-radius:20px 20px 0 0}
body.fa-easy #faSimple.faWithRoles{grid-template-columns:repeat(5,minmax(0,1fr))}
body.fa-easy #faSimple.faWithRoles>*{font-size:clamp(11px,3.55vw,14px);overflow-wrap:anywhere}
body.fa-easy #faSimple #faRoleSwitch{color:#ffdc91}
html[data-theme=aurora] body.fa-easy #faSimple #faRoleSwitch{color:#f8ccff}
body.fa-easy.fa-has-dock{padding-bottom:calc(95px + env(safe-area-inset-bottom))}
#faSimple>*{display:flex;position:relative;min-width:0;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:4px;padding:7px 0;min-height:54px;background:none;border:none;border-radius:14px;color:#fff4e3;text-decoration:none;cursor:pointer;font:700 14px/1.3 Manrope,system-ui}
#faSimple svg{width:22px;height:22px}
#faSimple [aria-current=page]{color:#ffdc91;background:#4d3924}
#faSimple small{position:absolute;top:2px;right:9px;color:white;background:#ad2643;padding:2px 6px;border-radius:16px}
html[data-theme=aurora] #faSimple{background:#1d1029}
html[data-theme=aurora] #faSimple [aria-current=page]{background:#4d305c;color:#f8ccff}
#faFind{background:#211c1a;color:#fff7e8;border:1px solid #ffffff33;padding:0;width:min(94vw,480px);max-width:96vw;max-height:85dvh;margin:auto;border-radius:22px;font:16px/1.45 Manrope,system-ui;overscroll-behavior:contain}
#faFind::backdrop{background:#080609bd}
#faFind .faHead{position:sticky;top:0;background:#211c1a;padding:14px 16px 10px;z-index:1}
#faFind h2{color:#ffdf9a;font-size:23px;margin:6px 0 15px}
#faFind input{width:100%;box-sizing:border-box;color:white;background:#ffffff0a;border:1px solid #b1a38b;border-radius:12px;padding:12px;font:inherit}
#faFind button,#faFind a{cursor:pointer;min-height:44px;background:none;border:none;color:inherit;text-decoration:none;font:inherit;text-align:left}
#faFind #faClose{float:right;text-align:center;width:44px;font-size:24px}
#faFind .faResults{padding:0 16px 22px}
#faFind .faResults>*{display:block;width:100%;padding:12px 4px;box-sizing:border-box;border-bottom:1px solid #ffffff24;font-weight:700;overflow-wrap:anywhere}
#faFind .faResults small{display:block;font-size:14px;color:#ddd0c2;font-weight:400;margin-top:3px}
#faFind .faHead [data-f]{display:inline-block;color:#ffdd97;padding:5px 8px;font-size:15px}
#faFind .faResults>*:hover,#faFind .faResults>*:focus-visible{background:#ffffff0d}
#faFind :focus-visible,#faSimple :focus-visible{outline:2px solid #ffda84;outline-offset:1px}
#fa-dock.fa-original{max-width:98vw;box-sizing:border-box;gap:1px;padding:5px}
#fa-dock.fa-original>*{flex:1 1 0;min-width:0}
#fa-dock.fa-original .fa-dock-lbl,#fa-dock.fa-original .fa-dock-lbl-s{max-height:24px;opacity:1;font-size:clamp(9px,1.8vw,11px);white-space:normal;line-height:1.05;overflow-wrap:anywhere}
#faUseNew{position:fixed;bottom:86px;right:12px;background:#312622;color:#ffdf9a;border:1px solid #bf9b54;border-radius:22px;padding:10px 14px;z-index:599;min-height:44px}
`;
const dialog=document.createElement('dialog');dialog.id='faFind';dialog.setAttribute('aria-labelledby','faHeading');
dialog.innerHTML='<div class="faHead"><button id="faClose" aria-label="Zavrieť">×</button><h2 id="faHeading"></h2><input id="faSearch" type="search" autocomplete="off" placeholder="Napríklad nemôžem prísť" aria-label="Hľadať v appke"><div><button data-f="search">Hľadať</button><button data-f="help">Pomoc</button><button data-f="my">Moje</button><button data-f="club">Klub</button></div></div><div class="faResults"></div>';
const nav=document.createElement('nav');nav.id='faSimple';nav.setAttribute('aria-label','Hlavná ponuka');
const old=legacy.querySelectorAll('a');
if(old.length<6||typeof dialog.showModal!=='function')return;
document.head.append(theme);document.body.append(dialog);
const list=dialog.querySelector('.faResults'),input=id('faSearch');
const restore=document.createElement('button');restore.id='faUseNew';restore.textContent='Nové menu';
document.body.append(restore);
const pref='fa_bar_v1_'+me.id;
function mode(easy){
 document.body.classList.toggle('fa-easy',easy);legacy.classList.toggle('fa-original',!easy);restore.hidden=easy;
 id('fa-role-menu')?.classList.remove('on');
}
function setMode(easy){mode(easy);try{localStorage.setItem(pref,easy?'easy':'classic')}catch{}}
restore.onclick=()=>setMode(true);
function highlight(){
 const k=staff&&['/admin','/trainer'].includes(location.pathname)?4:here?(location.hash==='#bookSection'?1:['#familyList','#membershipCard','#bookingsList','#qrCard'].includes(location.hash)?2:['#referralSection','#kamoskaBanner','#friendsCard'].includes(location.hash)?3:0):/^\/(schedule|online)/.test(location.pathname)?1:/^\/(community|hlavolam|fusion-x|ambasador|vencek)/.test(location.pathname)?3:2;
 Array.from(nav.children).forEach((a,i)=>{if(i===k)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
}
for(const [i,name] of ['Domov','Rozvrh','Moje','Klub'].entries()){
 const a=document.createElement(i<2?'a':'button');a.append(old[[0,1,4,3][i]].querySelector('svg').cloneNode(true),name);
 if(i<2)a.href=old[i].getAttribute('href');else a.onclick=()=>open(i===2?'my':'club');
 nav.append(a);
}
// Use the original dock's authorized role menu.
function addRoleSwitch(){
 if(!staff)return;
 const button=document.createElement('button');
 button.id='faRoleSwitch';button.type='button';
 button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','faFind');
 const icon=id('fa-switch').querySelector('svg')?.cloneNode(true);
 if(icon){icon.setAttribute('aria-hidden','true');button.append(icon)}
 button.append('Prepnúť');button.onclick=()=>open('roles');
 nav.classList.add('faWithRoles');nav.append(button);
}
addRoleSwitch();
document.body.append(nav);window.addEventListener('hashchange',highlight);highlight();
function badge(){
 nav.children[2].querySelector('small')?.remove();
 const b=old[5].querySelector('span:not(.fa-dock-lbl)');
 if(b){const s=document.createElement('small');s.textContent=b.textContent;s.title='Otvorené otázky';nav.children[2].append(s)}
}
new MutationObserver(badge).observe(old[5],{childList:true});badge();
function row(name,target,help=''){
 const command=target[0]==='!';
 const a=document.createElement(command?'button':'a');
 if(!command)a.href=target[0]==='#'?'/client-dashboard'+target:target;
 a.textContent=name;
 if(help){const hint=document.createElement('small');hint.textContent=help;a.append(hint)}
 a.onclick=e=>{
  dialog.close();
  if(command||target[0]==='#'&&here){e.preventDefault();run(target)}
 };
 list.append(a);
}
function showTarget(hash){
 const el=id(hash.slice(1));
 if(el&&el.getClientRects().length){
  if(location.hash!==hash)location.hash=hash;
  el.scrollIntoView({block:'start'});return true
 }
 return false
}
function run(t){
 if(t[0]==='#'){if(!showTarget(t))open('missing');return}
 if(t==='!theme'){id('fa-theme-btn').click();return}
 if(t==='!roles'){open('roles');return}
 if(t==='!guide'){open('guide');return}
 if(t==='!classic'){setMode(false);return}
 if(!here){location.href='/client-dashboard#fa-'+t.slice(1);return}
 if(t==='!qr')showMyQR();
 if(t==='!alerts'&&!notifOpen)toggleNotif();
 if(t==='!welcome')showWelcomeGuide(me,false);
 if(t==='!logout'&&confirm('Odhlásiť sa z Fusion Academy?'))logout();
}
function add(i){if(can(i))row(catalog[i][1],routes[i],catalog[i][2])}
function search(){
 list.replaceChildren();
 const words=norm(input.value).split(/\s+/).filter(w=>w.length>2||w==='qr');
 const hits=catalog.map(([g,name,info,syn],i)=>{
 const score=words.reduce((v,w)=>{const k=w.length>5?w.slice(0,-1):w;return v+(norm(name).includes(k)?6:norm(syn).includes(k)?4:norm(info).includes(k)?1:0)},0);
 return {i,score}
 }).filter(r=>can(r.i)&&(!input.value.trim()||r.score)).sort((a,b)=>b.score-a.score);
 if(!hits.length)row('Nenašli sme zhodu. Otvoriť podporu','/support','Skús aj QR, platba alebo rezervácia.');
 hits.forEach(r=>add(r.i))
}
function open(k){
 id('faHeading').textContent=({my:'Moje',club:'Klub',search:'Čo chceš urobiť?',help:'Pomoc',guide:'Ako na to?',roles:'Prepnúť rolu',missing:'Teraz tu nič nie je'})[k];
 input.hidden=k!=='search';input.value='';list.replaceChildren();
 if(k==='my'){
  if(staff){add(48);row('Podpora · '+(nav.querySelector('small')?.textContent||'otvoriť'),'/support')}
  [1,2,9,10,13].forEach(add);row('Obchod','/obchod','Členstvá, vstupy, súkromné hodiny, podujatia a doplnky');
  [43,44,45,11,12,14,15,16,17,46,47,49].forEach(add);row('Pôvodné menu','!classic','K novému menu sa môžeš kedykoľvek vrátiť.')
 }
 if(k==='club')[24,26,27,25,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42].forEach(add);
 if(k==='help')[50,51,52,53,4,11,10].forEach(add);
 if(k==='guide'){
  row('1. Vyber si hodinu','#bookSection','Pozri si mesto, čas a trénera. Skontroluj a potvrď rezerváciu.');
  row('2. Pri dverách ukáž QR kód','!qr','Ak máš deti, vyber hore správne meno.');
  row('3. Pozvi kamarátku','#referralSection','Otvor svoje odporúčania a skopíruj pozvánku.');
  row('Otvoriť pôvodného sprievodcu','!welcome','Fotka, narodeniny a odmeny.')
 }
 if(k==='missing'){row('Pozrieť moje vstupy','#membershipCard','Táto možnosť sa zobrazí podľa účtu alebo dostupnej ponuky.');add(51)}
 if(k==='roles'&&staff)id('fa-role-menu')?.querySelectorAll('a').forEach(a=>{
  const href=a.getAttribute('href');
  const assistant=a.dataset.role==='assistant'||(!a.dataset.role&&a.textContent.includes('Asistent'));
  const labels={'/client-dashboard':'Osobné menu','/admin':'Admin','/trainer':assistant?'Asistent':'Tréner'};
  row(labels[href]||a.textContent,href,href===location.pathname?'Práve tu si':'');
 });
 if(k==='search')search();
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;(input.hidden?id('faClose'):input).focus()
}
input.oninput=search;id('faClose').onclick=()=>dialog.close();
dialog.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>open(b.dataset.f));
document.querySelectorAll('[data-fa-open]').forEach(b=>{b.hidden=false;b.onclick=e=>{e.preventDefault();open(b.dataset.faOpen)}});
let easy=!window.FA_I18N||window.FA_I18N.lang==='sk';
try{const saved=localStorage.getItem(pref);if(saved)easy=saved==='easy'}catch{}
mode(easy);
if(here){
 const hash=location.hash;
 if(['#fa-qr','#fa-alerts','#fa-welcome','#fa-logout'].includes(hash)){
  history.replaceState(null,'',location.pathname+location.search);
  run('!'+hash.slice(4))
 }else if(routes.includes(hash)){
  let n=0;const timer=setInterval(()=>{if(location.hash!==hash||showTarget(hash))clearInterval(timer);else if(++n===20){clearInterval(timer);open('missing')}},150)
 }
}
};
