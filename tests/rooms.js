// Renders one furnished room per theme to /tmp/room_<theme>.png and checks the shop as a real student and as a finisher.
const {chromium}=require(process.env.PW||'/opt/npm-tools/node_modules/playwright'),A=require('assert'),path=require('path');
const L={u2:[['fire',-4,0],['vase',-1,0],['plants',0,0],['lavender',2,0],['wreath',-1,-1],['swing',1,2],['rug',-2,2],['tea',-2,2],['chair',-4,3],['basket',4,5]],
u3:[['cabinet',-4,0],['map',-2,-1],['stall',0,0],['umbrella',4,0],['elephant',-2,0],['mat',-2,2],['table',-1,2],['cushion',-3,3],['daybed',2,4],['suitcase',-4,5]],
u4:[['shelf',-4,0],['clock',-2,-1],['desk',-1,0],['chair',0,1],['files',2,0],['trophy',4,0],['rug',-1,3],['sofa',-4,3],['laptop',4,3],['mug',4,5]],
u5:[['bench',-4,0],['tools',-1,-1],['steam',1,0],['shelf',3,0],['rug',-1,2],['stool',-3,2],['robot',-1,3],['barrel',4,3],['toolbox',2,4],['paint',-4,5]],
u6:[['bed',-4,0],['vine',-1,-1],['tree',0,0],['mushroom',2,0],['jar',4,0],['rug',-1,3],['table',1,3],['chair',-2,3],['pond',3,5],['books',-4,5]],
u7:[['piano',-4,0],['art',-1,-1],['speaker',-1,0],['records',1,0],['guitar',4,0],['rug',-1,2],['easel',-3,3],['drums',2,3],['camera',-4,5],['paints',3,5]],
u8:[['counter',-4,0],['menu',-1,-1],['pastry',0,0],['succulent',2,0],['sofa',2,2],['rug',-1,2],['table',-1,2],['chair',-2,3],['boba',-4,4],['cake',4,5]],
star:[['throne',-1,0],['lamp',1,-1],['telescope',3,1],['rug',-1,2]]};
(async()=>{const b=await chromium.launch(),p=await(await b.newContext({viewport:{width:860,height:640}})).newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/phaser*.js',r=>r.fulfill({path:'/tmp/ph/node_modules/phaser/dist/phaser.min.js',contentType:'application/javascript'}));await p.route(/fonts\./,r=>r.abort());await p.route(/script\.google/,r=>/action=login/.test(r.request().url())?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"ok":true,"room":"4/1"}'}):r.abort());
 await p.goto('file://'+path.join(__dirname,'../index.html'));await p.waitForTimeout(800);await p.fill('#lg-sid','12345');await p.fill('#lg-no','5');await p.click('#lg-go');await p.waitForTimeout(1500);
 await p.waitForFunction(()=>!document.getElementById('cc-start-btn').disabled);await p.fill('#cc-name','Mint');await p.click('#cc-start-btn');await p.waitForTimeout(1500);
 await p.evaluate(()=>{document.getElementById('help-modal').classList.remove('show');['main','apprentice','rival'].forEach(k=>defeatGuardian('u3',k));Wallet.coins=60;HouseUI.enter();});await p.waitForTimeout(600);
 await p.evaluate(()=>{HouseUI.start();HouseUI.tab='shop';HouseUI.render();});
 A.ok(await p.evaluate(()=>window.__house.game.canvas.getBoundingClientRect().right<=document.getElementById('house-panel').getBoundingClientRect().left+1),'room fits beside the panel at once');
 A.match(await p.textContent('#house-body h4'),/Thai Journey/);A.ok((await p.textContent('#house-body')).includes('Starlight Palace · 🔒 Master all 8 chapters'));
 await p.click('[data-id=u3_daybed]');A.equal(await p.evaluate(()=>Wallet.coins),60);await p.evaluate(()=>HouseUI.pick({id:'star_throne'}));A.equal(await p.evaluate(()=>House.inv.star_throne),undefined);
 await p.screenshot({path:'/tmp/shop.png'});await p.click('[data-id=u3_table]');A.equal(await p.evaluate(()=>Wallet.coins),20);await p.evaluate(()=>HouseUI.finish(true));
 for(const t in L){const n=await p.evaluate(([t,l])=>{House.items=[];House.inv={};l.forEach(([k])=>House.inv[t+'_'+k]=1);const c=houseClean({inv:House.inv,items:l.map(([k,x,y])=>({i:t+'_'+k,x,y})),wall:t,floor:t},false);Object.assign(House,c);window.__house.draw();window.__house.toDoor();return c.items.length;},[t,L[t]]);A.equal(n,L[t].length,t+' layout');await p.waitForTimeout(250);await p.locator('#game-container canvas').screenshot({path:`/tmp/room_${t}.png`});}
 // finishing all 8 chapters opens the special set (once each) and the bigger room
 await p.evaluate(()=>{HouseUI.leave();UNITS.forEach(u=>['main','apprentice','rival'].forEach(k=>defeatGuardian(u.id,k)));});await p.waitForTimeout(600);await p.evaluate(()=>{document.getElementById('victory-screen').classList.remove('show');House.inv={};House.items=[];saveHouse();HouseUI.enter();});await p.waitForTimeout(600);
 const r=await p.evaluate(()=>{HouseUI.start();for(let i=0;i<2;i++){HouseUI.tab='shop';HouseUI.pick({id:'star_throne'});}HouseUI.finish(true);return[House.inv.star_throne,window.__house.size.cols]});A.deepEqual(r,[1,11]);
 A.deepEqual(errs,[]);console.log('rooms ok');await b.close();})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
