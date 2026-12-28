"use strict";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=s=>String(s??"").normalize("NFKC").trim();
const unique=a=>[...new Set(a)];
const unit="公克|毫克|毫升|gm|mg|kg|ml|cc|g|錢|兩|分|斤|克|粒|片|包|枚|顆|支|個|條|帖|丸|錠|隻|瓶|適量";
const amount=new RegExp("^(.*?)\\s*(\\d+(?:\\.\\d+)?)\\s*("+unit+")?\\s*$","i");
const bareUnit=new RegExp("(?:"+unit+")$","i");
const inputNumber=new RegExp("\\d+(?:\\.\\d+)?\\s*(?:"+unit+")?","gi");
const mark=/^[★☆◆◇●※*＊#◎•]+/;
function splitOutside(s,separator) {
  let out=[], cur="",depth=0;
  for(const c of norm(s)) {
    if("([【".includes(c)) depth++;
    if(")]】".includes(c)) depth=Math.max(0,depth-1);
    if(depth===0&&separator.test(c)){if(cur.trim())out.push(cur.trim());cur="";} else cur+=c;
  }
  if(cur.trim())out.push(cur.trim()); return out;
}
const adminPattern=/^(?:A91\b|P56001\b|[A-Z]\d{2,}\s)/i;
function herbClean(s){return norm(s).replace(mark,"").replace(/\s+/g,"");}
function outside(s){return s.replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g,"");}
function parseIngredient(raw){
  const text=norm(raw), notes=[];
  if(adminPattern.test(text))return {herb:text,dose:null,unit:null,raw,excluded:true,notes:["行政或照護費項目，不納入藥味比對"]};
  if(new RegExp("^\\d+(?:\\.\\d+)?\\s*(?:"+unit+")?$","i").test(text))return {herb:text,dose:null,unit:null,raw,excluded:true,notes:["只有劑量、缺少藥名，不納入藥味比對"]};
  const m=text.match(amount);
  let herb=text,dose=null,u=null;
  if(m && m[1].trim()){
    herb=m[1].trim(); u=m[3]||null;
    if(/\d/.test(outside(herb))){
      // Repeated decimals or embedded numbers outside annotations are not silently converted.
      herb=herb.split(/\s*\d/)[0].trim();
      notes.push("數字格式異常，未擷取劑量");
    }else if(!u){dose=Number(m[2]);notes.push("原文未標示劑量單位");}
    else if(u==="適量"){notes.push("原文標為適量，未擷取劑量");}
    else {dose=Number(m[2]);}
  } else {
    if(/(?:gm|mg|ml|cc|g)$/i.test(text)){herb=text.replace(/(?:gm|mg|ml|cc|g)$/i,"").trim();notes.push("有單位但缺少數字");}
    else notes.push("無可辨識數字劑量");
  }
  herb=herbClean(herb);
  if(!herb){herb=text;notes.push("藥名待確認");}
  return {herb,dose,unit:u,raw,notes};
}
function splitConcatenated(part){
  if(adminPattern.test(part))return [part];
  const pattern=new RegExp("(\\([^)]*\\)|\\[[^\\]]*\\]|【[^】]*】)|(\\d+(?:\\.\\d+)?\\s*(?:"+unit+")?)","gi");
  let start=0,segments=[];
  for(const m of part.matchAll(pattern)){
    if(m[1])continue;
    const end=m.index+m[0].length, tail=part.slice(end);
    // A second recognizable herb must follow the quantity, not another decimal or annotation.
    if(/^\s*[★☆◆◇●※*\u3400-\u9fff]/.test(tail)){
      const piece=part.slice(start,end).trim();if(piece)segments.push(piece);start=end;
    }
  }
  const rest=part.slice(start).trim();if(rest)segments.push(rest);
  return segments.length?segments:[part];
}
function parseComposition(s){
  let parts=splitOutside(s,/[、,;\n\r|]/), items=[];
  for(const part of parts)for(const piece of splitConcatenated(part))items.push(parseIngredient(piece));
  return items;
}
// Explicit spelling/ordering aliases; do not blend distinct medicinals or preparation types.
const aliases=new Map();
for(const group of [
 ["北沙參","沙參北"],["枸杞子","枸杞"],["麥門冬","麥冬"],["天門冬","天冬"],["大棗","紅棗"],
 ["白芍","芍藥白","白芍(白芍藥)"],["赤芍","芍藥赤"],["川牛膝","牛膝川(杜)","牛膝川"],
 ["懷牛膝","牛膝懷"],["熟地黃","熟地","地黃熟"],["生地黃","生地","地黃生"],
 ["浙貝母","貝母浙","貝母(浙)"],["炙甘草","甘草炙"],["薑半夏","半夏姜","半夏薑"],
 ["杭菊花","菊花杭"],["川黃柏","黃柏川"],["川黃連","黃連川"],
 ["白茯苓","茯苓白"],["沙苑子","沙苑蒺藜(沙苑子)","蒺藜沙苑"],["紫丹參","丹參紫"],
 ["神麴","神曲"],["僵蠶","殭蠶"],["半枝蓮","半支蓮"],["肉蓯蓉","肉蓰蓉"],
 ["何首烏(製)","製何首烏"],["生大黃","大黃生"],["酒大黃","大黃酒"],["炒白朮","白朮炒"],
 ["金銀花","金銀花(銀花)"],["龍膽草","龍膽草(龍膽)"],["栝蔞實","栝蔞實(栝樓)"],
 ["佛手","佛手柑"],["三七","三七(川七)"],["小茴香","茴香小"],["炙淫羊藿","淫羊藿(炙)"],
 ["生脈飲","心舒寧(生脈飲)"],["桃核承氣湯","桃仁承氣湯(桃核承氣湯)"],
 ["仙方活命飲","真人活命飲(仙方活命飲)"],["藳本","蒿本"]
]) for(const a of group)aliases.set(herbClean(a),group[0]);
function canonical(s){
  let h=herbClean(s); if(aliases.has(h))return aliases.get(h);
  // Remove only handling/dispensing annotations, not preparation or species labels.
  h=h.replace(/\((?:包|搗|碎|切|切片|打碎|研粉|研粉沖服|沖服|沖服粉|自費|粗粉|濾袋|包煎|先煎)(?:[、,.\s]*(?:包|搗|碎|切|切片|打碎|研粉|研粉沖服|沖服|沖服粉|自費|粗粉|濾袋|包煎|先煎))*\)/g,"").replace(/【濾袋】/g,"");
  return aliases.get(h)||h;
}
const broad=new Map([["何首烏(製)","何首烏"],["白茯苓","茯苓"],["杭菊花","菊花"],["紫丹參","丹參"],["川黃柏","黃柏"],["川黃連","黃連"]]);
function parseQuery(s){
  const pattern=new RegExp("(\\([^)]*\\)|\\[[^\\]]*\\]|【[^】]*】)|(\\d+(?:\\.\\d+)?\\s*(?:"+unit+")?)","gi");
  const t=norm(s).replace(pattern,(_,keep)=>keep||" ");
  return unique(splitOutside(t,/[、,;|\s]/).map(herbClean).filter(Boolean));
}
function keyFor(h, inputKeys, loose){
  const k=canonical(h);
  if(loose && broad.has(k) && inputKeys.has(broad.get(k)) && !inputKeys.has(k))return broad.get(k);
  return k;
}
function formulaFromRow(name,composition,row,sheet){
  const items=parseComposition(composition);
  return {name:String(name).trim(),herbs:unique(items.filter(x=>!x.excluded).map(x=>x.herb)),items,raw:String(composition),sourceRow:row,sourceSheet:sheet};
}
function rowsToDB(rows,sheet){
  let header=-1,ni=-1,ci=-1;
  for(let i=0;i<Math.min(25,rows.length);i++){
    let r=rows[i].map(x=>norm(x).toLowerCase());
    ni=r.findIndex(x=>["套餐名稱","組套","組套名稱","方名","方劑名稱","name"].includes(x));
    ci=r.findIndex(x=>["藥物含劑量單位","組成","藥味","composition","herbs","ingredients"].includes(x));
    if(ni>=0&&ci>=0){header=i;break;}
  }
  if(header<0)throw Error("找不到標題欄。請使用「套餐名稱／藥物含劑量單位」或「組套／組成」。");
  let records=[],issues=[],seen=new Set();
  for(let i=header+1;i<rows.length;i++){
    const r=rows[i],name=norm(r[ni]),comp=String(r[ci]??"").trim();
    if(!name&&!comp)continue;
    if(!name||!comp){issues.push({name:name||"未命名",row:i+1,message:"缺方名或組成，未匯入"});continue;}
    const sig=JSON.stringify([name,comp]);
    if(seen.has(sig)){issues.push({name,row:i+1,message:"方名及原始組成完全重複，已略過"});continue;}seen.add(sig);
    records.push(formulaFromRow(name,comp,i+1,sheet));
  }
  if(!records.length)throw Error("沒有讀到有效組套。");
  return {schemaVersion:3,sourceSheet:sheet,records,importIssues:issues};
}
function fromJSON(data){
  const source=Array.isArray(data)?data:data.records;
  if(!Array.isArray(source)||!source.length)throw Error("JSON 必須為組套陣列，或含 records 的資料庫物件。");
  let records=[],issues=[];
  for(let i=0;i<source.length;i++){
    const r=source[i];if(!r||!r.name){issues.push({row:i+1,name:"未命名",message:"缺少方名，未匯入"});continue;}
    let items=Array.isArray(r.items)?r.items:Array.isArray(r.ingredients)?r.ingredients:Array.isArray(r.herbs)?r.herbs.map(herb=>({herb,dose:null})):null;
    if(!items||!items.length){issues.push({row:i+1,name:String(r.name),message:"缺少組成，未匯入"});continue;}
    items=items.filter(x=>x&&x.herb).map(x=>({herb:String(x.herb),dose:Number.isFinite(x.dose)?x.dose:null,unit:x.unit??null,raw:x.raw??String(x.herb)+(x.dose??"")+(x.unit??""),excluded:Boolean(x.excluded),notes:Array.isArray(x.notes)?x.notes.map(String):[]}));
    records.push({name:String(r.name),herbs:unique(items.filter(x=>!x.excluded).map(x=>x.herb)),items,raw:String(r.raw??items.map(x=>x.raw).join("、")),sourceRow:r.sourceRow??i+1,sourceSheet:r.sourceSheet??data.sourceSheet??"JSON"});
  }
  if(!records.length)throw Error("沒有有效組套。");
  return {schemaVersion:3,sourceSheet:data.sourceSheet??"JSON",records,importIssues:[...(Array.isArray(data.importIssues)?data.importIssues:[]),...issues]};
}
function parseCSV(text){
  const rows=[];let row=[],cell="",q=false; text=text.replace(/^\uFEFF/,"");
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(q&&text[i+1]==='"'){cell+='"';i++;}else q=!q;}else if(!q&&c===","){row.push(cell);cell="";}else if(!q&&(c==="\n"||c==="\r")){if(c==="\r"&&text[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell="";}else cell+=c;}
  if(q)throw Error("CSV 引號未閉合。");if(cell||row.length){row.push(cell);rows.push(row);}return rows;
}
// Small read-only XLSX reader using browser-native ZIP deflate and XML. Supports regular .xlsx tables.
async function readXlsx(buffer){
  const u8=new Uint8Array(buffer),v=new DataView(buffer);let end=-1;
  for(let i=u8.length-22;i>=Math.max(0,u8.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error("不是可讀取的 XLSX ZIP 檔。");const count=v.getUint16(end+10,true),entries=new Map();let pos=v.getUint32(end+16,true);
  const decoder=new TextDecoder();
  for(let i=0;i<count;i++){
    if(v.getUint32(pos,true)!==0x02014b50)throw Error("XLSX ZIP 目錄異常。");
    const method=v.getUint16(pos+10,true),size=v.getUint32(pos+20,true),uncompressed=v.getUint32(pos+24,true),n=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),off=v.getUint32(pos+42,true);
    const name=decoder.decode(u8.slice(pos+46,pos+46+n)); entries.set(name,{method,size,off,uncompressed});pos+=46+n+extra+comment;
  }
  async function read(path){
    const e=entries.get(path);if(!e)return null;if(e.uncompressed>50*1024*1024)throw Error("工作表過大，請拆分檔案。");
    const start=e.off+30+v.getUint16(e.off+26,true)+v.getUint16(e.off+28,true),bytes=u8.slice(start,start+e.size);
    if(e.method===0)return decoder.decode(bytes);if(e.method!==8)throw Error("不支援的 ZIP 壓縮格式。");
    if(typeof DecompressionStream==="undefined")throw Error("瀏覽器不支援 Excel 解壓縮，請使用新版 Chrome/Edge 或另存 CSV。");
    return decoder.decode(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  }
  function xml(s){if(!s)throw Error("XLSX 缺少必要 XML。");let d=new DOMParser().parseFromString(s,"application/xml");if(d.querySelector("parsererror"))throw Error("XLSX XML 解析失敗。");return d;}
  const tags=(node,n)=>Array.from(node.getElementsByTagNameNS("*",n));
  const wb=xml(await read("xl/workbook.xml")),rel=xml(await read("xl/_rels/workbook.xml.rels"));
  const rels=new Map(tags(rel,"Relationship").map(x=>[x.getAttribute("Id"),x.getAttribute("Target")]));
  const ss=await read("xl/sharedStrings.xml"),shared=ss?tags(xml(ss),"si").map(si=>tags(si,"t").map(t=>t.textContent).join("")):[];
  const sheetList=tags(wb,"sheet").map(el=>({name:el.getAttribute("name"),path:rels.get(el.getAttribute("r:id")||el.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id"))})).filter(x=>x.path);
  const resolve=p=>p.startsWith("/")?p.slice(1):"xl/"+p.replace(/^\.\//,"");
  return {sheets:sheetList,async getRows(index){
    const sheet=sheetList[index];if(!sheet)throw Error("工作表不存在。");const doc=xml(await read(resolve(sheet.path)));let rows=[];
    for(const row of tags(doc,"row")){const num=Number(row.getAttribute("r")||rows.length+1);if(num>100000)throw Error("工作表超過 100,000 列。");const a=[];
      for(const c of tags(row,"c")){const ref=c.getAttribute("r")||"",letters=ref.match(/^[A-Z]+/i)?.[0]||"",idx=letters?Array.from(letters.toUpperCase()).reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1:a.length;if(idx>1000)continue;
        let val=tags(c,"v")[0]?.textContent??"";if(c.getAttribute("t")==="s")val=shared[Number(val)]??"";else if(c.getAttribute("t")==="inlineStr")val=tags(c,"t").map(t=>t.textContent).join("");a[idx]=val;}
      rows[num-1]=a;}
    return Array.from({length:rows.length},(_,i)=>rows[i]||[]);
  }};
}
let db=null,pending=null,workbook=null;
function statDB(d){
  const names=new Map(),issues=[...(d.importIssues||[])], herbs=new Set();let searchable=0,variants=0;
  for(const f of d.records){names.set(f.name,(names.get(f.name)||0)+1);if(f.herbs.length)searchable++;for(const h of f.herbs)herbs.add(canonical(h));for(const x of f.items) for(const note of x.notes||[])issues.push({name:f.name,row:f.sourceRow,message:x.raw+"："+note});}
  for(const n of names.values())if(n>1)variants+=n;
  return {count:d.records.length,searchable,names:names.size,variants,herbs:herbs.size,issues};
}
function updateDB(d){db=d;const s=statDB(d);$("dbStatus").textContent=s.count+" 筆組套 · "+s.searchable+" 筆可比對 · "+(d.sourceSheet||"");$("search").disabled=false;$("downloadCurrent").disabled=false;$("reviewCurrent").disabled=false;runName();}
function renderAudit(d){
  const s=statDB(d);$("audit").hidden=false;$("auditStats").innerHTML=[["組套筆數",s.count],["不同方名",s.names],["同名版本筆數",s.variants],["待檢查/提示",s.issues.length]].map(([l,n])=>'<div class="metric"><strong>'+n+'</strong><span>'+l+'</span></div>').join("");
  let signatures=d=>new Set(d.records.map(f=>JSON.stringify([f.name,f.raw])));let diff="";if(db){let old=signatures(db),now=signatures(d);diff="與目前資料庫相比：新增或改變 "+[...now].filter(x=>!old.has(x)).length+" 筆原文版本；移除或改變 "+[...old].filter(x=>!now.has(x)).length+" 筆原文版本。";}
  $("diff").textContent=diff+" 可比對藥味的組套 "+s.searchable+" 筆。";
  $("auditTitle").textContent="檢查紀錄（"+s.issues.length+" 項）";
  $("auditList").innerHTML=s.issues.length?s.issues.map(x=>'<div class="audititem">第 '+esc(x.row)+' 列｜'+esc(x.name)+'<br>'+esc(x.message)+'</div>').join(""):"無檢查提示。";
}
function stage(d){pending=d;renderAudit(d);$("importStatus").textContent="已完成解析，請檢查資訊後套用或下載。";$("applyImport").disabled=false;$("downloadPending").disabled=false;}
function setError(e){pending=null;$("importStatus").textContent="匯入失敗："+e.message;$("audit").hidden=true;$("applyImport").disabled=true;$("downloadPending").disabled=true;}
async function importFile(file){if(!file)return;pending=null;workbook=null;$("sheetRow").hidden=true;$("audit").hidden=true;$("applyImport").disabled=true;$("downloadPending").disabled=true;$("importStatus").textContent="讀取中…";
  try{if(file.size>50*1024*1024)throw Error("檔案超過 50 MB，請拆分。");
  if(/\.xlsx$/i.test(file.name)){workbook=await readXlsx(await file.arrayBuffer());$("sheetSelect").innerHTML=workbook.sheets.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+'</option>').join("");const preferred=workbook.sheets.findIndex(s=>s.name==="組套整理");$("sheetSelect").value=String(Math.max(0,preferred));$("sheetRow").hidden=false;await parseSelected();}
  else if(/\.csv$/i.test(file.name))stage(rowsToDB(parseCSV(await file.text()),"CSV"));
  else if(/\.json$/i.test(file.name))stage(fromJSON(JSON.parse(await file.text())));
  else throw Error("請使用 .xlsx、.csv 或 .json。");
  }catch(e){setError(e);}
}
async function parseSelected(){try{const i=Number($("sheetSelect").value);stage(rowsToDB(await workbook.getRows(i),workbook.sheets[i].name));}catch(e){setError(e);}}
function download(d,name="formulas.json"){const blob=new Blob([JSON.stringify(d,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function taglist(a,cls=""){return a.length?'<div class="tags">'+a.map(h=>'<span class="tag '+cls+'">'+esc(h)+'</span>').join("")+'</div>':'<span class="tiny"> 無</span>';}
const pct=n=>(n*100).toFixed(0)+"%";
function searchStats(input,herbs,loose){
  const ik=new Set(input.map(canonical)), map=new Map();
  for(const h of herbs){let k=keyFor(h,ik,loose);if(!map.has(k))map.set(k,[]);if(!map.get(k).includes(h))map.get(k).push(h);}
  const hits=[...ik].filter(k=>map.has(k)),missing=[...map].filter(([k])=>!ik.has(k)).flatMap(([,v])=>v),extras=input.filter(h=>!map.has(canonical(h))),coverage=map.size?hits.length/map.size:0,precision=ik.size?hits.length/ik.size:0,score=.65*coverage+.35*precision;
  const matched=[...map].filter(([k])=>ik.has(k)).flatMap(([,v])=>v);
  const relaxed=[...map].filter(([k])=>ik.has(k)).flatMap(([k,v])=>v.filter(h=>canonical(h)!==k).map(h=>input.find(x=>canonical(x)===k)+" ≈ "+h));
  return {keys:new Set(map.keys()),hitKeys:new Set(hits),matched,missing,extras,relaxed,coverage,precision,score};
}
function rank(input,records,loose,min,gain,want){
  const all=records.map((f,i)=>({f,i,s:searchStats(input,f.herbs,loose)})).filter(x=>x.s.hitKeys.size&&x.s.coverage>=min).sort((a,b)=>b.s.score-a.s.score||b.s.hitKeys.size-a.s.hitKeys.size||a.i-b.i);
  let combo=null;const best=all[0];
  if(want&&best&&best.s.precision<1){
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      const a=all[i],b=all[j];if(a.f.name===b.f.name)continue;
      if(![...a.s.hitKeys].some(k=>!b.s.hitKeys.has(k))||![...b.s.hitKeys].some(k=>!a.s.hitKeys.has(k)))continue;
      const union=unique([...a.f.herbs,...b.f.herbs]),s=searchStats(input,union,loose);
      if(s.precision<=best.s.precision+1e-9||s.precision-best.s.precision+1e-9<gain||s.score-best.s.score<.02-1e-9)continue;
      if(!combo||s.score>combo.s.score)combo={a,b,s};
    }
  }
  return {all,combo};
}
function optionsFor(s){return '<div class="stat"><span>方內覆蓋 '+pct(s.coverage)+'</span><span>輸入命中 '+pct(s.precision)+'</span><span>命中 '+s.hitKeys.size+' 味</span></div><div class="label">符合藥味</div>'+taglist(s.matched)+'<div class="label">輸入多出（可能加味）</div>'+taglist(s.extras,"extra")+'<div class="label">方內未輸入（可能減味）</div>'+taglist(s.missing,"missing")+(s.relaxed.length?'<p class="notice">基原名稱近似：'+esc(s.relaxed.join("、"))+'。炮製或品項差異需人工確認。</p>':"");}
function rawDetails(f){return '<details><summary>原始組成／劑量 · 第 '+esc(f.sourceRow)+' 列</summary><p class="raw">'+esc(f.raw)+'</p>'+(f.items.some(x=>x.notes?.length)?'<p class="tiny">有劑量或資料格式提示，請回查原檔。</p>':"")+'</details>';}
function clamp(id,def,min,max){let raw=$(id).value,num=raw===""?def:Number(raw);return Math.max(min,Math.min(max,Number.isFinite(num)?num:def));}
function runSearch(){
  $("results").innerHTML="";$("parsed").innerHTML="";
  if(!db){$("resultStatus").textContent="尚未載入資料庫。";return;}
  const input=parseQuery($("query").value),loose=$("loose").checked;
  if(!input.length){$("resultStatus").textContent="請輸入至少一味藥。";return;}
  const known=new Set(db.records.flatMap(f=>f.herbs.map(canonical))),unknown=input.filter(h=>!known.has(canonical(h))&&!(loose&&[...broad].some(([k,v])=>v===canonical(h)&&known.has(k))));
  $("parsed").innerHTML='<div class="label">辨識藥味（'+input.length+' 味）</div>'+taglist(input)+(unknown.length?'<p class="notice">資料庫未找到對應名稱：'+esc(unknown.join("、"))+'</p>':"");
  const {all,combo}=rank(input,db.records.filter(f=>f.herbs.length),loose,clamp("coverage",40,0,100)/100,clamp("gain",8,0,100)/100,$("combo").checked),top=Math.round(clamp("top",10,1,50));
  $("resultStatus").textContent="單方符合 "+all.length+" 筆，顯示前 "+Math.min(top,all.length)+" 筆。";
  let html="";
  if($("combo").checked)html+=combo?'<article class="result combo"><div class="section-label">合方比對候選</div><div class="titleline"><h3>'+esc(combo.a.f.name+" 合 "+combo.b.f.name)+'</h3><span class="score">'+pct(combo.s.score)+'</span></div>'+optionsFor(combo.s)+rawDetails(combo.a.f)+rawDetails(combo.b.f)+'</article>':'<p class="tiny">未找到符合提升門檻的兩方組合。</p>';
  html+=all.slice(0,top).map((x,i)=>'<article class="result '+(i===0?"best":"")+'"><div class="titleline"><h3>'+esc(x.f.name)+'</h3><span class="score">'+pct(x.s.score)+'</span></div>'+optionsFor(x.s)+rawDetails(x.f)+'</article>').join("");
  $("results").innerHTML=html||'<div class="empty">沒有符合門檻的結果。</div>';
}
function runName(){
  const q=norm($("nameQuery").value).toLowerCase();if(!q||!db){$("nameResults").innerHTML='<div class="empty">輸入方名即可查閱組成。</div>';return;}
  const hits=db.records.map((f,i)=>({f,i})).filter(x=>norm(x.f.name).toLowerCase().includes(q)).sort((a,b)=>(norm(b.f.name).toLowerCase()===q)-(norm(a.f.name).toLowerCase()===q)||a.i-b.i);
  $("nameResults").innerHTML='<p class="sub">共 '+hits.length+' 筆</p>'+hits.map(({f,i})=>'<article class="result namecard"><h3>'+esc(f.name)+'</h3>'+taglist(f.herbs)+rawDetails(f)+(f.herbs.length?'<button data-index="'+i+'">帶入藥味</button>':"")+'</article>').join("");
}
$("nameResults").addEventListener("click",e=>{const b=e.target.closest("button[data-index]");if(!b||!db)return;$("query").value=db.records[Number(b.dataset.index)].herbs.join("、");runSearch();$("query").scrollIntoView({behavior:"smooth",block:"center"});});
function admin(open){$("admin").hidden=!open;$("toggleAdmin").setAttribute("aria-expanded",String(open));}
$("toggleAdmin").onclick=()=>admin($("admin").hidden);$("closeAdmin").onclick=()=>admin(false);
$("fileInput").onchange=e=>importFile(e.target.files[0]);$("parseSheet").onclick=parseSelected;
$("applyImport").onclick=()=>{if(pending){updateDB(pending);$("importStatus").textContent="已套用到本次頁面。請下載 JSON 更新 GitHub。";if($("query").value.trim())runSearch();}};
$("reviewCurrent").onclick=()=>{if(db){renderAudit(db);$("importStatus").textContent="正在檢視目前使用中的資料庫。"+(pending?" 仍有一份待套用的匯入資料。":"");}};
$("downloadPending").onclick=()=>pending&&download(pending);$("downloadCurrent").onclick=()=>db&&download(db,"formulas-backup.json");
$("search").onclick=runSearch;$("nameQuery").oninput=runName;
$("clear").onclick=()=>{$("query").value="";$("parsed").innerHTML="";$("results").innerHTML="";$("resultStatus").textContent="";};
$("example").onclick=()=>{$("query").value="山茱萸、玉竹、何首烏、沙參北、枸杞、麥門冬、菟絲子、茯苓";if(db)runSearch();};
$("query").onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter")runSearch();};
(async()=>{try{
  if(window.EMBEDDED_DATABASE){updateDB(fromJSON(window.EMBEDDED_DATABASE));return;}
  const r=await fetch("./formulas.json",{cache:"no-store"});if(!r.ok)throw Error("HTTP "+r.status);updateDB(fromJSON(await r.json()));
}catch(e){$("dbStatus").textContent="無法自動讀取資料庫，請匯入 formulas.json 或 Excel。";admin(true);}})();
// Expose read-only utilities for automated validation and local maintenance tests.
window.FormulaTools={parseQuery,parseComposition,rowsToDB,fromJSON,readXlsx,rank,canonical,statDB,getCurrent:()=>db,getPending:()=>pending};
