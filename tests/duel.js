const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const PH='/tmp/ph/node_modules/phaser/dist/phaser.min.js', SURL='https://apps.example/exec';
(async()=>{
  const b=await chromium.launch(); const res={}; const posts=[]; const reqs=[];
  const ctx=await b.newContext({viewport:{width:1100,height:700}}); const p=await ctx.newPage();
  p.on('pageerror',e=>res.err=(res.err||'')+e.message+'|');
  await p.route('**/phaser*.js',r=>r.fulfill({path:PH,contentType:'application/javascript'}));
  await p.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await p.route('https://apps.example/**',async r=>{
    const rq=r.request(); if(rq.method()==='POST'){posts.push(rq.postData());return r.fulfill({status:200,body:'{"ok":true}'});}
    reqs.push(rq.url());
    r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({ok:true,board:[{nick:'Mint',acc:95,ms:4200},{nick:'Fah',acc:88,ms:6100}]})});
  });
  await p.addInitScript(u=>{localStorage.setItem('m4eq_syncurl',u);},SURL);
  await p.goto('file://'+require('path').join(__dirname,'../index.html')); await p.waitForTimeout(800);
  await p.fill('#lg-sid','00001');await p.fill('#lg-no','1234');await p.click('#lg-go');await p.waitForTimeout(1200);
  await p.fill('#cc-name','Tester'); await p.click('#cc-start-btn'); await p.waitForTimeout(1500);
  await p.evaluate(()=>document.getElementById('help-modal').classList.remove('show'));
  await p.evaluate(()=>{State.opened.add('u1');openProgressModal();}); 
  res.btn=await p.evaluate(()=>!!document.getElementById('open-duel-btn'));
  await p.click('#open-duel-btn'); await p.waitForTimeout(1500);
  res.rows=await p.evaluate(()=>document.querySelectorAll('.duel-row').length);
  res.names=await p.evaluate(()=>[...document.querySelectorAll('.duel-info b')].map(x=>x.textContent));
  res.req=reqs[0];
  await p.click('.duel-go >> nth=0'); await p.waitForTimeout(800);
  res.enemy=await p.textContent('#battle-enemy-name');
  let rounds=0;
  for(let k=0;k<40;k++){
    if(await p.$('#duel-again')) break;
    if(await p.$('#battle-next-btn')){ await p.click('#battle-next-btn'); await p.waitForTimeout(150); continue; }
    const mv=await p.$$('#battle-moves .move-btn');
    if(mv.length){ const ci=await p.evaluate(()=>Battle.card.correct); const idx = (rounds%4===3)? (ci+1)%4 : ci; await mv[idx].click(); rounds++; await p.waitForTimeout(900); continue; }
    await p.waitForTimeout(300);
  }
  res.rounds=rounds; res.end=await p.evaluate(()=>document.getElementById('battle-box').innerText.slice(0,160));
  res.stats=await p.evaluate(()=>JSON.stringify({duel:Stats.duel,acc:Stats.acc.u1}));
  res.cards=await p.evaluate(()=>JSON.stringify(Battle.duel&&Battle.duel.deck.slice(0,2).map(c=>[c.prompt,c.choices[c.correct]])));
  await p.evaluate(()=>syncNow(false)); await p.waitForTimeout(500);
  const last=posts[posts.length-1]; res.u1=last&&JSON.parse(last).u[0];
  // again button gives different deck
  await p.click('#duel-again'); await p.waitForTimeout(600); res.again=await p.textContent('#battle-enemy-name');
  console.log(JSON.stringify(res,null,1)); await b.close();
})();
