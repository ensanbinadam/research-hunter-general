'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),C=require('../assets/core.js');
const category={id:'kept',title:'تصنيف محفوظ',language:'ar',terms:['مصطلح من المكتبة','#من_المكتبة']};
const state=(changes={})=>C.validateState({version:1,categories:[category],selected:['kept'],extra:'إضافة للتصنيفات',options:{platform:'x'},inputMode:'direct',directTerms:'الرياضيات السعودية\n#تعليم_الرياضيات\nSaudi mathematics',...changes});
const source=fs.readFileSync(path.join(__dirname,'../assets/app.js'),'utf8');
test('direct search uses only typed phrases and hashtags without requiring a category',()=>{
 for(const categories of [[],[category]]){
  const s=state({categories,selected:categories.length?['kept']:[]}),before=JSON.stringify(s.categories),p=C.buildSearchPlan(s);
  assert.deepEqual(p.terms,['الرياضيات السعودية','#تعليم_الرياضيات','Saudi mathematics']);assert.equal(JSON.stringify(s.categories),before);assert.equal(p.inputMode,'direct');
 }
});
test('mixed delimiters remove duplicate terms and retain numeric versions and hashtag spelling',()=>{
 const p=C.buildSearchPlan(state({directTerms:'3.5 turbo\n#فجر_اليمن،فجر اليمن;#فجر_اليمن\n3.5 turbo\n1. فكرة'}));
 assert.deepEqual(p.terms,['3.5 turbo','#فجر_اليمن','فجر اليمن','فكرة']);assert.equal(p.duplicates,2);
});
test('direct search uses the unchanged platform builders with independent limits and native URLs',()=>{
 const s=state(),text=s.directTerms;
 for(const platform of ['x','youtube','tiktok','google']){
  s.options=C.normalizeOptions({...s.options,platform,batchSize:2,videoBatchSize:2,googleBatchSize:2});const p=C.buildSearchPlan(s),old=C.buildPlan(C.parseTerms(text),s.options);
  assert.deepEqual(p.batches,old.batches);assert.equal(s.directTerms,text);assert.equal(s.selected[0],'kept');assert.ok(p.batches.every(b=>new URL(b.url).protocol==='https:'));assert.ok(p.terms.includes('#تعليم_الرياضيات'));
 }
});
test('switching between modes restores category extras without incorporating hidden direct text',()=>{
 const s=state(),before=JSON.stringify(s);s.inputMode='categories';const p=C.buildSearchPlan(s);
 assert.deepEqual(p.terms,['مصطلح من المكتبة','#من_المكتبة','إضافة للتصنيفات']);s.inputMode='direct';assert.equal(JSON.stringify(s),before);
});
test('blank direct input stays blank despite selected categories',()=>{
 const p=C.buildSearchPlan(state({directTerms:' \n، ;\n'}));assert.equal(p.terms.length,0);assert.equal(p.batches.length,0);
});
test('oversized direct lists and terms are refused without truncation or library edits',()=>{
 const s=state({directTerms:Array.from({length:2001},(_,i)=>'مصطلح '+i).join('\n')}),before=JSON.stringify(s);assert.throws(()=>C.buildSearchPlan(s),/2000/);assert.equal(JSON.stringify(s),before);
 assert.throws(()=>C.buildSearchPlan(state({directTerms:'أ'.repeat(501)})),/500/);
 const allowed=C.buildSearchPlan(state({directTerms:Array.from({length:2000},(_,i)=>'ت'+i).join('\n')}));assert.equal(allowed.terms.length,2000);
});
test('old state and archives default to categories and preserve exact saved round URLs',()=>{
 const old=state();delete old.inputMode;delete old.directTerms;const plan=C.buildPlan(category.terms,{batchSize:1});old.session={terms:plan.terms,options:plan.options,index:1,opened:[0]};
 const restored=C.parseArchive(JSON.stringify(C.backupArchive(old))).state;assert.equal(restored.inputMode,'categories');assert.equal(restored.directTerms,'');assert.deepEqual(C.buildPlan(restored.session.terms,restored.session.options).batches,plan.batches);assert.equal(restored.session.index,1);assert.deepEqual(restored.session.opened,[0]);assert.ok(!Object.hasOwn(restored.session,'inputMode'));
});
test('direct input and named sessions survive local storage and complete backup restoration',()=>{
 const s=state(),p=C.buildSearchPlan(s);s.session={inputMode:'direct',terms:p.terms,options:p.options,index:0,opened:[0],startedAt:'2026-12-08'};s.savedSessions=[C.validateSavedSession({...s.session,name:'بحث مباشر',id:'direct-one'})];
 const map=new Map(),storage=new C.StorageManager({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)});assert.equal(storage.save(s).ok,true);
 const loaded=storage.read().state;assert.equal(loaded.directTerms,s.directTerms);assert.equal(loaded.session.inputMode,'direct');assert.equal(loaded.savedSessions[0].inputMode,'direct');
 const restored=C.parseArchive(JSON.stringify(C.safetyBackup(loaded,loaded.options))).state;assert.deepEqual(restored,loaded);
 assert.equal(C.isSessionStale(restored.session,C.buildSearchPlan(restored)),false);restored.inputMode='categories';assert.equal(C.isSessionStale(restored.session,{...p,inputMode:'categories'}),true);
});
test('imports validate new mode and text fields strictly; local repair preserves the raw damaged state',()=>{
 for(const change of [{inputMode:'other'},{directTerms:null},{directTerms:[]},{directTerms:'x'.repeat(150001)}]){
  const bad={...state(),...change};assert.throws(()=>C.validateState(bad));assert.throws(()=>C.parseArchive(JSON.stringify({format:'research-hunter-general-backup',version:1,categories:bad.categories,state:bad})));
  const original=JSON.stringify(bad),map=new Map([['research-hunter-general.v1',original]]),store=new C.StorageManager({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)}),read=store.read();
  assert.equal(read.blocked,false);assert.deepEqual(read.state.categories,bad.categories);assert.ok(read.warning);assert.equal(JSON.parse(map.get('research-hunter-general.v1.recovery'))[0].raw,original);
 }
});
function handlers(s){
 const fields=new Map(),listeners=new Map(),messages=[];const ctx=vm.createContext({C,state:s,lastValidOptions:C.normalizeOptions(s.options),resumedSessionName:'',renderPlan(){},schedulePlan(){},scheduleSave(){},saveNow(){},syncSearchFields(){},toast:m=>messages.push(m),$:id=>{if(!fields.has(id))fields.set(id,{value:'',checked:false,addEventListener:(kind,fn)=>listeners.set(id+':'+kind,fn)});return fields.get(id)}});
 vm.runInContext(source.slice(source.indexOf('  function planned()'),source.indexOf('  function renderSearchInput()')),ctx);
 vm.runInContext(source.slice(source.indexOf('  function startSearch()'),source.indexOf('  function duplicateCategory(')),ctx);
 vm.runInContext(source.slice(source.indexOf("  for (const [field, mode]"),source.indexOf("\n  $('categoryFilter')")),ctx);
 return {ctx,fields,listeners,messages};
}
test('actual mode and typing handlers preserve both inputs and the prepared session',()=>{
 const s=state(),e=handlers(s);vm.runInContext('startSearch()',e.ctx);const snapshot=JSON.stringify(s.session);
 e.fields.get('inputModeCategories').checked=true;e.listeners.get('inputModeCategories:change')();assert.equal(s.inputMode,'categories');
 e.fields.get('inputModeDirect').checked=true;e.listeners.get('inputModeDirect:change')();e.fields.get('directTerms').value='نص أحدث';e.listeners.get('directTerms:input')();assert.equal(s.directTerms,'نص أحدث');assert.equal(s.extra,'إضافة للتصنيفات');assert.deepEqual(s.selected,['kept']);assert.equal(JSON.stringify(s.session),snapshot);
});
test('actual prepare/reset handlers never search selected categories for empty direct input or erase typed text',()=>{
 const s=state({directTerms:''}),e=handlers(s);vm.runInContext('startSearch()',e.ctx);assert.equal(s.session,null);assert.match(e.messages[0],/اكتب/);
 s.directTerms='بحث خاص';e.listeners.get('resetFilters:click')();assert.equal(s.directTerms,'بحث خاص');assert.equal(s.extra,'إضافة للتصنيفات');vm.runInContext('startSearch()',e.ctx);assert.equal(s.session.inputMode,'direct');assert.deepEqual(Array.from(s.session.terms),['بحث خاص']);
});
