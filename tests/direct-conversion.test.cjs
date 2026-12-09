'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../assets/core.js'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const category=()=>C.validateCategory({id:'kept',title:'تعليم',description:'وصف محفوظ',language:'ar',symbol:'ع',terms:['تعليم الرياضيات','#تعليم_الرياضيات'],reviews:[{term:'تعليم الرياضيات',status:'excluded',note:'مراجعة محفوظة'}],preset:{platform:'google',googleSite:'example.org'}});
const opts=changes=>({destination:'new',organization:'one',title:'تصنيف جديد',description:'',...changes});
const rows=text=>C.inspectDirectConversion(text).rows;
test('empty direct conversion refuses save and mixed terms report original duplicates and validity',()=>{
 assert.equal(C.inspectDirectConversion('').valid,0);assert.throws(()=>C.previewDirectConversion([],[],opts()),/حدّد/);const i=C.inspectDirectConversion('عبارة\n#وسم\nعبارة\n#وسم خاطئ');assert.equal(i.total,4);assert.equal(i.duplicates,1);assert.equal(i.valid,2);assert.equal(i.hashtags,2);assert.equal(i.phrases,1);
});
test('phrases-only hashtags-only and mixed direct lists create compatible categories',()=>{
 for(const text of ['عبارة أولى\nعبارة ثانية','#وسم_أول\n#وسم_ثان','عبارة\n#وسم']){const p=C.previewDirectConversion([],rows(text),opts());assert.equal(p.added,2);assert.equal(p.targets.length,1);assert.equal(C.parseArchive(JSON.stringify(C.categoryArchive(p.categories,p.targetIds))).categories[0].terms.length,2);}
});
test('selection editing and deletion affect preview only and exclude invalid terms explicitly',()=>{
 const original='أول\nثان\n#وسم',r=rows(original);r[0].term='مصطلح محرر';r[1].selected=false;r.push({term:'#غير صالح',selected:true});const p=C.previewDirectConversion([],r,opts());assert.deepEqual(p.targets[0].terms,['مصطلح محرر','#وسم']);assert.equal(p.excluded,1);assert.equal(p.invalid.length,1);assert.equal(original,'أول\nثان\n#وسم');
});
test('existing destination merges by explicit ID preserving reviews preset title and previous term spellings',()=>{
 const base=[category()],before=JSON.stringify(base),r=rows('تعليم الرياضيات\nمصطلح جديد');r.push({...r[1]});const p=C.previewDirectConversion(base,r,opts({destination:'existing',targetId:'kept'}));assert.equal(JSON.stringify(base),before);assert.equal(p.added,1);assert.equal(p.existing,1);assert.equal(p.duplicates,1);assert.deepEqual(p.categories[0].reviews,base[0].reviews);assert.deepEqual(p.categories[0].preset,base[0].preset);assert.equal(p.categories[0].title,'تعليم');assert.equal(p.categories[0].terms.length,3);
});
test('conflicting new names are renamed in preview and do not silently merge',()=>{
 const p=C.previewDirectConversion([category()],rows('مصطلح'),opts({title:'تعليم'}));assert.equal(p.renamed,1);assert.equal(p.targets[0].title,'تعليم (2)');assert.equal(p.categories.length,2);assert.equal(p.categories[0].terms.length,2);
});
test('type organization creates independent categories without invented hierarchy',()=>{
 const p=C.previewDirectConversion([],rows('عبارة\n#وسم'),opts({organization:'type'}));assert.equal(p.targets.length,2);assert.match(p.targets[0].title,/عبارات/);assert.match(p.targets[1].title,/هاشتاقات/);assert.ok(p.categories.every(c=>!Object.hasOwn(c,'parentId')));
});
test('script grouping isolates mixed and other scripts without claiming semantic language detection',()=>{
 const p=C.previewDirectConversion([],rows('العربية\nEnglish\nالعربية English\n日本語'),opts({organization:'language'}));assert.equal(p.targets.length,3);assert.equal(p.categories.find(c=>c.title.includes('مختلط')).terms.length,2);assert.ok(p.categories.every(c=>c.language==='mixed'));
});
test('manual grouping requires names for all selected rows and combines equivalent group labels',()=>{
 const r=rows('أول\nثان\n#وسم');assert.throws(()=>C.previewDirectConversion([],r,opts({organization:'manual'})),/المجموعة/);r[0].group='أخبار';r[1].group='أخبار';r[2].group='وسوم';const p=C.previewDirectConversion([],r,opts({organization:'manual'}));assert.equal(p.targets.length,2);assert.equal(p.targets[0].terms.length,2);
});
test('category and library limits fail atomically without partial categories',()=>{
 const base=Array.from({length:50},(_,i)=>({...category(),id:'c-'+i,title:'ت'+i})),before=JSON.stringify(base);assert.throws(()=>C.previewDirectConversion(base,rows('جديد'),opts()),/50/);assert.equal(JSON.stringify(base),before);const full={...category(),terms:Array.from({length:2000},(_,i)=>'ت'+i)};assert.throws(()=>C.previewDirectConversion([full],rows('جديد'),opts({destination:'existing',targetId:'kept'})),/2000/);assert.equal(full.terms.length,2000);
});
test('semantic classification prompt uses actual category archive schema and preserves source terms',()=>{
 const terms=['الطاقة الشمسية','#الطاقة_الشمسية','Solar energy'],p=C.buildTermClassificationPrompt(terms,'الطاقة');assert.ok(p.includes(JSON.stringify(terms,null,2)));assert.match(p,/research-hunter-categories/);assert.match(p,/"version": 2/);assert.match(p,/لا تولّد مصطلحات إضافية/);assert.match(p,/لا تسقط مصطلحًا/);assert.throws(()=>C.buildTermClassificationPrompt([]),/حدّد/);
});
test('reverse copy supports merge replace cancellation by omission and rejects overflow without truncation',()=>{
 assert.equal(C.prepareDirectTransfer('أول\n#وسم',['أول','ثان'],'merge'),'أول\n#وسم\nثان');assert.equal(C.prepareDirectTransfer('قديم',['جديد'],'replace'),'جديد');assert.throws(()=>C.prepareDirectTransfer('قديم',['جديد'],'cancel'));assert.throws(()=>C.prepareDirectTransfer(Array.from({length:2000},(_,i)=>'ت'+i).join('\n'),['آخر'],'merge'),/2000/);assert.throws(()=>C.prepareDirectTransfer('', ['#غير صالح'],'replace'),/مصطلحات/);
});
test('actual app transaction persists before mutation and leaves all data intact on quota failure or storage lock',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../assets/app.js'),'utf8'),start=source.indexOf('  function commitDirectChanges('),end=source.indexOf('  function scheduleSave()',start);const state={version:1,categories:[category()],directTerms:'أصل',options:C.normalizeOptions({platform:'google'}),draft:C.defaultDraft(),selected:['kept'],savedSessions:[],samples:[]};
 for(const blocked of [false,true]){let saves=0;const ctx=vm.createContext({C,state:C.clone(state),lastValidOptions:state.options,writeBlocked:blocked,saveTimer:1,clearTimeout(){},warn(){},storage:{save(){saves++;return{ok:false,warning:'QuotaExceededError'};}}});vm.runInContext(source.slice(start,end),ctx);assert.throws(()=>vm.runInContext("commitDirectChanges({categories:[],directTerms:'بديل'})",ctx));assert.equal(JSON.stringify(ctx.state),JSON.stringify(state));assert.equal(saves,blocked?0:1);}
 let saved;const ctx=vm.createContext({C,state:C.clone(state),lastValidOptions:state.options,writeBlocked:false,saveTimer:1,clearTimeout(){},warn(){},storage:{save(candidate){saved=C.clone(candidate);return{ok:true};}}});vm.runInContext(source.slice(start,end),ctx);vm.runInContext("commitDirectChanges({directTerms:'نجاح'})",ctx);assert.equal(saved.directTerms,'نجاح');assert.equal(ctx.state.directTerms,'نجاح');assert.equal(ctx.state.categories[0].reviews[0].note,'مراجعة محفوظة');
});
test('conversion can round-trip through storage full backup and Web library with original session unchanged',()=>{
 const oldSession={terms:['جلسة قديمة'],options:C.normalizeOptions({platform:'x'}),index:0},p=C.previewDirectConversion([category()],rows('مصطلح\n#وسم'),opts()),s=C.validateState({version:1,categories:p.categories,selected:['kept'],directTerms:'مصطلح\n#وسم',inputMode:'direct',options:{platform:'google'},session:oldSession});const restored=C.parseArchive(JSON.stringify(C.backupArchive(s))).state;assert.deepEqual(restored.session,C.validateState({...s,session:oldSession}).session);assert.equal(restored.directTerms,s.directTerms);assert.deepEqual(C.parseArchive(JSON.stringify(C.webLibraryArchive(s.categories,p.targetIds))).categories,p.targets.map(t=>s.categories.find(c=>c.id===t.id)));
});
