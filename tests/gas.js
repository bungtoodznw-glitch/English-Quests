// Runs the real Code.gs against an in-memory spreadsheet.
const vm=require('vm'),fs=require('fs'),path=require('path');
module.exports=function(){
  const tabs={};
  function sheet(rows){return{rows,getLastRow(){return rows.length},setFrozenRows(){},hideSheet(){},
    getRange(r,c,n=1,m=1){const cells=()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>{const v=(rows[r-1+i]||[])[c-1+j];return v===undefined?'':v}));
      return{getValues:cells,getValue:()=>cells()[0][0],getDisplayValues:()=>cells().map(x=>x.map(String)),setNumberFormat(){return this},insertCheckboxes(){return this},
        setValues(v){v.forEach((row,i)=>{while(rows.length<r+i)rows.push([]);row.forEach((x,j)=>{if(String(x).length>50000)throw Error('cell limit');rows[r-1+i][c-1+j]=x})});return this}}}}}
  tabs.Roster=sheet([['ห้อง','เลขที่','เลขประจำตัว','','','','','ชื่อ-สกุล'],['4/1','5','12345','','','','','SECRET NAME'],['4/1','6','12346','','','','','OTHER NAME'],['4/2','1','50001','','','','','FAR NAME'],['ทดสอบ','1','00901','','','','','ครู หนึ่ง'],['ทดสอบ','2','00902','','','','','ครู สอง']]);
  tabs.M4Q_Data=sheet([['h']]);
  const cache={};let locks=0,uid=0;
  const ctx={console,Date,JSON,Math,Number,String,isFinite,Array,Utilities:{getUuid:()=>'uuid-'+String(++uid).padStart(12,'0')},
    SpreadsheetApp:{openById:()=>({getSheetByName:n=>tabs[n]||null,insertSheet:n=>tabs[n]=sheet([])}),flush(){}},
    CacheService:{getScriptCache:()=>({get:k=>k in cache?cache[k]:null,put:(k,v)=>{cache[k]=v},remove:k=>{delete cache[k]}})},
    LockService:{getScriptLock:()=>({waitLock(){locks++},releaseLock(){locks--}})},
    ContentService:{MimeType:{JSON:1},createTextOutput:t=>({t,setMimeType(){return this}})}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(process.env.GS||path.join(__dirname,'../Code.gs'),'utf8'),ctx);
  return{tabs,cache,get locks(){return locks},get:q=>JSON.parse(ctx.doGet({parameter:q}).t),post:b=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(b)}}).t)};
};
