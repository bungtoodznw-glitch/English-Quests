const test=require('node:test'),A=require('assert'),fs=require('fs'),path=require('path');
const s=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const H=new Function(s.split('/*HOUSE-PURE*/')[1]+';return {HOUSE_ITEMS,houseSize,houseFits,houseAnchor,houseLeft,houseClean}')();
const small=H.houseSize(false),big=H.houseSize(true);
test('sizes',()=>{A.deepEqual([small.cols,small.rows,big.cols,big.rows],[9,7,11,8]);});
test('fits: bounds, overlap, door, wall, rug',()=>{const f=(items,id,x,y,sz=small,ex)=>H.houseFits(items,sz,id,x,y,ex);
  A.ok(f([],'u1_bed',-4,0));A.ok(!f([],'u1_bed',3,0));A.ok(!f([],'u1_bear',0,6));A.ok(!f([],'u1_bear',0,5));A.ok(f([],'u1_bear',0,5,big));A.ok(!f([],'u1_bear',0,7,big));
  const it=[{i:'u1_bed',x:-4,y:0}];A.ok(!f(it,'u1_bear',-3,1));A.ok(f(it,'u1_bear',-3,2));A.ok(f(it,'u1_bed',-3,0,small,it[0]));
  A.ok(f(it,'u1_rug',-4,0));A.ok(!f([{i:'u1_rug',x:0,y:0}],'u1_rug',1,1));A.ok(f([],'u1_rug',-1,5));
  A.ok(f([],'u1_heart',0,-1));A.ok(!f([],'u1_heart',0,0));A.ok(!f([],'u1_bear',0,-1));});
test('every tappable cell keeps the piece inside',()=>{const a=H.houseAnchor('u1_bed',4,0,small);A.ok(H.houseFits([],small,'u1_bed',a.x,a.y));});
test('stock',()=>{const h={inv:{u1_bear:2},items:[{i:'u1_bear',x:0,y:0},{i:'s_desk',x:1,y:0}]};A.equal(H.houseLeft(h,'u1_bear'),1);A.equal(H.houseLeft(h,'s_desk'),0);A.equal(H.houseLeft(h,'u1_bed'),0);});
test('damaged or impossible layouts are cleaned',()=>{const h=H.houseClean({inv:{u1_bear:1,zzz:3},items:[{i:'u1_bear',x:0,y:0},{i:'u1_bear',x:1,y:0},{i:'zzz',x:0,y:0},{i:'s_desk',x:99,y:0},null]},false);A.equal(h.items.length,1);A.deepEqual(H.houseClean(null,false).items,[]);});
test('8 themes of 10 pieces cost 380 each; special set is free, one each',()=>{const V=Object.values(H.HOUSE_ITEMS);for(let k=1;k<=8;k++){const q=V.filter(x=>x.t==='u'+k);A.equal(q.length,10);A.equal(q.reduce((a,b)=>a+b.p,0),380);A.equal(q.filter(x=>x.k==='wall').length,1);A.equal(q.filter(x=>x.k==='rug').length,1);}
  const z=V.filter(x=>x.t==='star');A.equal(z.length,4);A.ok(z.every(x=>x.p===0&&x.m===1));});
test('every piece has art and fits an empty small room',()=>{const a=JSON.parse(s.match(/const HOUSE_ART = (\{.*?\});/)[1]);Object.entries(H.HOUSE_ITEMS).forEach(([id,it])=>{if(it.t!=='s')A.ok(a[id],id);A.ok(H.houseFits([],small,id,-4,it.k==='wall'?-1:0),id);A.ok(it.k!=='rug'||it.dh<=it.h*32,id);A.ok(it.k!=='wall'||it.dh<=50,id);});});
