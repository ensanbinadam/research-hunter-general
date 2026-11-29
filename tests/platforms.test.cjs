'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),C=require('../assets/core.js');
const terms=['تعليم الرياضيات','#رياضيات','تعليم الرياضيات'];
const cat=()=>({id:'general-math',title:'رياضيات',description:'تعليم',symbol:'ع',language:'ar',terms:terms.slice(0,2),preset:C.normalizeOptions({platform:'youtube'})});
const state=platform=>({version:1,categories:[cat()],selected:['general-math'],exportSelected:['general-math'],options:C.normalizeOptions({platform}),extra:'',draft:C.defaultDraft(),session:null,savedSessions:[],samples:[]});
const memory=()=>{const data=new Map();return{data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};

test('native platform URLs round-trip Arabic, hashtags and punctuation exactly once',()=>{
 const q='تعليم الرياضيات #تعليم & 3.5 + 25%';
 for(const [platform,host,route,param] of [['x','x.com','/search','q'],['youtube','www.youtube.com','/results','search_query'],['tiktok','www.tiktok.com','/search','q']]){
  const url=new URL(C.searchUrl(q,'latest',platform));assert.equal(url.protocol,'https:');assert.equal(url.host,host);assert.equal(url.pathname,route);assert.equal(url.searchParams.get(param),q);
 }
});

test('non-X plans deduplicate and use one plain phrase without applying stored X filters',()=>{
 for(const platform of ['youtube','tiktok']){
  const opts={platform,accounts:['math_demo'],since:'2026-01-01',exclude:'إعلان',required:'مدرسة',language:'ar',noReplies:true,batchSize:20};
  const plan=C.buildPlan(terms,opts);assert.deepEqual(plan.terms,terms.slice(0,2));assert.equal(plan.batches.length,2);
  assert.deepEqual(plan.batches.map(b=>b.query),terms.slice(0,2));assert.ok(plan.batches.every(b=>b.terms.length===1&&!b.query.includes('from:')));assert.equal(plan.options.accounts[0],'math_demo');assert.equal(plan.options.since,opts.since);
 }
});

test('switching back to X retains the original batching and filters',()=>{
 const opts=C.buildPlan(terms,{platform:'tiktok',accounts:['math_demo'],language:'ar',since:'2026-01-01',exclude:'إعلان',batchSize:8}).options;
 const plan=C.buildPlan(terms,{...opts,platform:'x'});assert.equal(plan.batches.length,1);
 assert.equal(plan.batches[0].query,'("تعليم الرياضيات" OR #رياضيات) lang:ar from:math_demo since:2026-01-01 -"إعلان"');assert.equal(new URL(plan.batches[0].url).searchParams.get('f'),'live');
});

test('new storage uses an isolated key and does not read or overwrite X storage',()=>{
 const m=memory();m.setItem('research-hunter-web.v1','original bytes');m.setItem('research-hunter-web.v1.theme','dark');
 const manager=new C.StorageManager(m);assert.equal(manager.read().state,null);assert.equal(manager.save(state('youtube')).ok,true);
 assert.equal(m.getItem('research-hunter-web.v1'),'original bytes');assert.equal(m.getItem('research-hunter-web.v1.theme'),'dark');assert.ok(m.getItem('research-hunter-general.v1'));
});

test('general backup retains platform, named session position, opened rounds and samples',()=>{
 const s=state('tiktok'), plan=C.buildPlan(terms,s.options);s.session={terms:plan.terms,options:plan.options,index:1,opened:[0],startedAt:'2026-11-29'};s.savedSessions=[{...s.session,id:'saved-general',name:'تجربة',savedAt:'2026-11-29'}];
 s.samples=[C.validateSample({platform:'tiktok',query:plan.batches[1].query,type:'latest',label:'عينة',reviewed:10,relevant:8})];
 const backup=C.backupArchive(s);assert.equal(backup.format,'research-hunter-general-backup');const restored=C.parseArchive(JSON.stringify(backup)).state;
 assert.equal(restored.options.platform,'tiktok');assert.equal(restored.savedSessions[0].options.platform,'tiktok');assert.equal(restored.session.index,1);assert.deepEqual(restored.session.opened,[0]);assert.equal(restored.samples[0].platform,'tiktok');assert.equal(restored.categories[0].preset.platform,'youtube');
});

test('old X full backups and rich libraries remain importable with X as the default platform',()=>{
 const s=state('x');delete s.options.platform;delete s.categories[0].preset.platform;delete s.draft.platform;
 const archive={format:'research-hunter-web-backup',version:1,categories:s.categories,state:s};const restored=C.parseArchive(JSON.stringify(archive)).state;assert.equal(restored.options.platform,'x');assert.equal(restored.categories[0].preset.platform,'x');
 const library=C.parseArchive(JSON.stringify({format:'research-hunter-web-library',version:1,categories:s.categories}));assert.equal(library.categories[0].preset.platform,'x');
});

test('unknown platforms reject imports atomically instead of silently changing destinations',()=>{
 for(const platform of ['unknown','__proto__',null,{}])assert.throws(()=>C.normalizeOptions({platform}),/منصة/);
 const s=state('youtube');s.options.platform='other';assert.throws(()=>C.parseArchive(JSON.stringify({format:'research-hunter-general-backup',version:1,categories:s.categories,state:s})),/منصة/);
 assert.throws(()=>C.validateSample({platform:'other',label:'عينة',query:'بحث',reviewed:1,relevant:1}),/منصة/);
});

test('changing only the selected platform marks saved context stale without changing its URLs',()=>{
 const first=C.buildPlan(terms,{platform:'youtube'}),session={terms:first.terms,options:first.options,index:0};const before=JSON.stringify(session);
 assert.equal(C.isSessionStale(session,C.buildPlan(terms,{platform:'tiktok'})),true);assert.equal(JSON.stringify(session),before);assert.ok(first.batches[0].url.startsWith('https://www.youtube.com/'));
});

test('CSV exports name the platform and preserve every native round URL',()=>{
 const plan=C.buildPlan(terms,{platform:'youtube'}),csv=C.planCSV(plan);assert.equal(csv.charCodeAt(0),0xfeff);assert.ok(csv.includes('يوتيوب'));for(const batch of plan.batches)assert.ok(csv.includes(batch.url));
});

test('sample comparisons never merge the same experiment name across different platforms',()=>{
 const samples=['x','youtube','tiktok'].map(platform=>C.validateSample({platform,label:'نفس التجربة',reviewed:10,relevant:7,query:'رياضيات'}));
 const summary=C.summarizeSamples(samples);assert.equal(summary.length,3);assert.deepEqual(new Set(summary.map(s=>s.platform)),new Set(['x','youtube','tiktok']));assert.ok(summary.every(s=>s.reviewed===10));assert.ok(C.samplesSummaryCSV(summary).includes('تيك توك'));
});

test('sample replay retains the original platform and old samples default to X',()=>{
 const sample=C.validateSample({platform:'youtube',label:'عينة',query:'رياضيات',reviewed:10,relevant:7});assert.equal(new URL(C.searchUrl(sample.query,sample.type,sample.platform)).host,'www.youtube.com');
 assert.equal(C.validateSample({label:'قديمة',query:'بحث',reviewed:1,relevant:1}).platform,'x');
});

test('review tab opening allows only exact native search routes with no credentials or fragments',()=>{
 const opened=[],opener=(...args)=>{opened.push(args);return {opener:{}};},tab=new C.XTab(opener);
 for(const platform of ['x','youtube','tiktok'])assert.equal(tab.navigate(C.searchUrl('رياضيات','latest',platform)),true);
 assert.equal(opened.length,3);
 for(const url of ['https://www.youtube.com.evil.test/results?search_query=a','https://user:pass@www.tiktok.com/search?q=a','https://www.youtube.com/watch?v=a','https://x.com/search?q=a#other','javascript:alert(1)'])assert.throws(()=>tab.navigate(url),/رابط/);
});

test('generator targets each platform and keeps the shared JSON contract and evidence rules',()=>{
 for(const platform of ['x','youtube','tiktok','all']){
  const prompt=C.makePrompt({...C.defaultDraft(),topic:'تعليم الرياضيات',platform});assert.ok(prompt.includes(platform==='all'?'مصطلحات مشتركة':C.platformLabel(platform)));assert.ok(prompt.includes('لا تختلق'));assert.ok(prompt.includes('research-hunter-draft'));if(platform!=='x')assert.ok(prompt.includes('أعده قائمة فارغة'));
 }
 assert.throws(()=>C.makePrompt({...C.defaultDraft(),topic:'بحث',platform:'other'}),/منصة/);
});

test('new plans reject oversize or empty-after-cleaning queries without losing terms',()=>{
 for(const platform of ['youtube','tiktok']){assert.throws(()=>C.buildPlan(['a'.repeat(381)],{platform}),/أطول/);assert.throws(()=>C.buildPlan(['"\\"'],{platform}),/فارغة/);assert.equal(C.buildPlan([],{platform}).batches.length,0);}
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.ok(html.includes('نسخة بحث عامة'));assert.ok(html.includes('id="searchPlatform"'));assert.ok(html.includes('id="generatorPlatform"'));
});

test('single-phrase platforms bound rendered rounds without truncating the library',()=>{
 const many=Array.from({length:2001},(_,i)=>'عبارة '+i),before=many.slice();
 for(const platform of ['youtube','tiktok']){assert.throws(()=>C.buildPlan(many,{platform}),/2000/);assert.equal(C.buildPlan(many.slice(0,2000),{platform}).batches.length,2000);}
 assert.deepEqual(many,before);assert.ok(C.buildPlan(many,{platform:'x'}).batches.length<2001);
});
