const {chromium}=require(process.env.PW||'/opt/npm-tools/node_modules/playwright'),A=require('assert'),path=require('path');
(async()=>{const b=await chromium.launch();for(const [nm,vp] of [['p',{width:412,height:860}],['l',{width:860,height:412}]]){
 const p=await(await b.newContext({viewport:vp})).newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/phaser*.js',r=>r.fulfill({path:'/tmp/ph/node_modules/phaser/dist/phaser.min.js',contentType:'application/javascript'}));await p.route(/fonts\./,r=>r.abort());await p.route(/script\.google/,r=>/action=login/.test(r.request().url())?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"ok":true,"room":"4/1"}'}):r.abort());
 await p.goto('file://'+path.join(__dirname,'../index.html'));await p.waitForTimeout(600);await p.fill('#lg-sid','12345');await p.fill('#lg-no','5');await p.click('#lg-go');await p.waitForTimeout(1500);
 await p.waitForFunction(()=>!document.getElementById('cc-start-btn').disabled);await p.fill('#cc-name','Mint');await p.click('#cc-start-btn');await p.waitForTimeout(1500);
 await p.evaluate(()=>{document.getElementById('help-modal').classList.remove('show');});
 await p.click('#house-btn');A.equal(await p.evaluate(()=>HouseUI.inside),false,'locked before a chapter is mastered');A.ok(await p.isVisible('#visit-modal'));await p.click('#visit-close');
 await p.evaluate(()=>{['main','apprentice','rival'].forEach(k=>defeatGuardian('u1',k));Wallet.coins=100;saveWallet();});
 await p.click('#house-btn');await p.waitForTimeout(700);A.ok(await p.evaluate(()=>HouseUI.inside));
 await p.click('#house-decorate');await p.waitForTimeout(300);await p.click('[data-t=shop]');await p.click('[data-id=u1_bed]');A.equal(await p.evaluate(()=>Wallet.coins),30);
 const tapCell=async(x,y)=>{const q=await p.evaluate(([x,y])=>{const h=window.__house,c=h.cameras.main,r=h.game.canvas.getBoundingClientRect(),k=r.width/h.scale.width,wx=(x+h.size.half+.5)*32,wy=y<0?-30:(y+.5)*32;return[r.left+((wx-c.midPoint.x)*c.zoom+c.width/2)*k,r.top+((wy-c.midPoint.y)*c.zoom+c.height/2)*k]},[x,y]);await p.mouse.click(...q);await p.waitForTimeout(120);};
 await tapCell(-3,1);A.deepEqual(await p.evaluate(()=>House.items),[{i:'u1_bed',x:-4,y:0,f:0}]);
 await p.click('[data-a=flip]');await tapCell(2,3);A.deepEqual(await p.evaluate(()=>House.items),[{i:'u1_bed',x:1,y:2,f:1}]);
 await p.click('#house-cancel');A.equal(await p.evaluate(()=>House.items.length),0);A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(HOUSE_KEY)).inv.u1_bed),1,'purchase survives cancel');
 await p.click('#house-decorate');await p.click('[data-t=shop]');await p.evaluate(()=>document.querySelector('[data-id=u1_wardrobe]').click());A.equal(await p.evaluate(()=>Wallet.coins),30,'cannot overspend');
 // furnish a full room
 await p.evaluate(()=>{Object.keys(HOUSE_ITEMS).filter(i=>HOUSE_ITEMS[i].t==='u1').forEach(i=>House.inv[i]=2);House.wall=House.floor='u1';House.items=houseClean({inv:House.inv,items:[['u1_bed',-4,0],['u1_lamp',4,0],['u1_vanity',0,0],['u1_wardrobe',2,0],['s_plant',4,6],['u1_heart',-1,-1],['u1_heart',4,-1],['u1_rug',-1,2],['u1_bear',-1,2],['u1_pouf',1,3],['u1_dresser',3,3],['s_shelf',-4,4],['s_globe',-3,4],['u1_pillow',-2,4]].map(([i,x,y])=>({i,x,y}))},false).items;window.__house.draw();HouseUI.tab='shop';HouseUI.render();});
 await p.waitForTimeout(300);await p.screenshot({path:`/tmp/house_${nm}_edit.png`});await p.click('[data-t=mine]');await p.evaluate(()=>HouseUI.pick({id:'u1_rug'}));await p.waitForTimeout(200);await p.screenshot({path:`/tmp/house_${nm}_place.png`});
 await p.click('#house-done');await p.waitForTimeout(3200);await p.screenshot({path:`/tmp/house_${nm}.png`});
 // walls and furniture stop the player; the doormat leads out
 await p.keyboard.down('ArrowUp');await p.waitForTimeout(2500);await p.keyboard.up('ArrowUp');const y=await p.evaluate(()=>window.__house.player.y);A.ok(y>20,'stopped by furniture '+y);
 await p.evaluate(()=>window.__house.toDoor());await p.keyboard.down('ArrowDown');await p.waitForTimeout(900);await p.keyboard.up('ArrowDown');A.equal(await p.evaluate(()=>HouseUI.inside),false,'walked out');
 await p.waitForTimeout(400);A.ok(await p.evaluate(()=>window.__scene.scene.isActive()));await p.screenshot({path:`/tmp/house_${nm}_out.png`});
 await p.reload();await p.waitForTimeout(1200);A.equal(await p.evaluate(()=>House.items.length),14,'kept after reload');
 A.deepEqual(errs,[]);console.log(nm,'ok');}
 await b.close();})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
