'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../assets/core.js');
const terms=['رجال الفجر','حملة رجال الفجر','#رجال_الفجر','3.5 turbo','رجال الفجر'];
const state=(options)=>({version:1,categories:[{id:'google-demo',title:'بحث تجريبي',language:'ar',terms:terms.slice(0,4),preset:options}],selected:['google-demo'],options,extra:'',draft:{...C.defaultDraft(),platform:'google',topic:'بحث متخصص'},session:null,savedSessions:[],samples:[]});

test('Google has independent open-word defaults and preserves hashtag URL data',()=>{
 const p=C.buildPlan(terms,{platform:'google'});assert.equal(p.options.googleBatchSize,4);assert.equal(p.options.googleMatch,'words');assert.equal(p.batches.length,1);
 assert.deepEqual(p.terms,terms.slice(0,4));assert.equal(p.batches[0].query,'((رجال الفجر) OR (حملة رجال الفجر) OR #رجال_الفجر OR (3.5 turbo))');
 const u=new URL(p.batches[0].url);assert.equal(u.origin,'https://www.google.com');assert.equal(u.pathname,'/search');assert.equal(u.searchParams.get('q'),p.batches[0].query);assert.equal(u.hash,'');assert.deepEqual([...u.searchParams.keys()],['q']);
});
test('Google exact phrases, domain and exclusions apply to the entire OR group',()=>{
 const p=C.buildPlan(terms.slice(0,2),{platform:'google',googleMatch:'exact',googleSite:'https://EXAMPLE.org/',googleExclude:'إعلان، وظائف عن بعد',accounts:['old'],since:'2026-01-01',required:'old_required',exclude:'old_exclude'});
 assert.equal(p.batches[0].query,'("رجال الفجر" OR "حملة رجال الفجر") site:example.org -"إعلان" -"وظائف عن بعد"');
 assert.ok(!/from:|since:|old_required|old_exclude/.test(p.batches[0].query));assert.equal(p.options.accounts[0],'old');
});
test('independent Google rounds support open and exact matches without OR',()=>{
 for(const match of ['words','exact']){const p=C.buildPlan(terms,{platform:'google',googleBatchSize:1,googleMatch:match});assert.equal(p.batches.length,4);assert.ok(p.batches.every(b=>!b.query.includes(' OR ')));assert.equal(p.batches[0].query,match==='exact'?'"رجال الفجر"':'رجال الفجر');}
});
test('Google rejects invalid settings and domains rather than injecting operators',()=>{
 for(const size of [0,21,1.2,'',NaN,Infinity])assert.throws(()=>C.normalizeOptions({platform:'google',googleBatchSize:size}),/1 إلى 20/);
 for(let size=1;size<=20;size++)assert.equal(C.normalizeOptions({googleBatchSize:String(size)}).googleBatchSize,size);
 for(const googleSite of ['evil.test OR site:other.test','https://user:pass@example.org','example.org/path','example.org?q=a','javascript:alert(1)','example.org#x','example.org:8080',{},null])assert.throws(()=>C.normalizeOptions({googleSite}),/نطاق|موقع/);
 for(const fields of [{googleMatch:'other'},{googleExclude:[]},{googleExclude:'a'.repeat(1001)},{googleExclude:Array.from({length:31},(_,i)=>'x'+i).join(',')}])assert.throws(()=>C.normalizeOptions(fields),/Google/);
});
test('Google open-word terms cannot introduce unquoted operators or parentheses',()=>{
 const q=C.buildPlan(['a) OR site:evil.test (b','-excluded +required'],{platform:'google',googleBatchSize:1}).batches.map(b=>b.query);
 assert.deepEqual(q,['"a)" "OR" "site:evil.test" "(b"','"-excluded" "+required"']);
});
test('Google splits within conservative full-query budgets with filters and no lost terms',()=>{
 const input=Array.from({length:20},(_,i)=>'تعليم الرياضيات المتخصص للمرحلة الابتدائية '+i),copy=[...input];
 const p=C.buildPlan(input,{platform:'google',googleBatchSize:20,googleSite:'example.org',googleExclude:'وظائف، إعلان'});assert.ok(p.batches.length>1);assert.deepEqual(p.batches.flatMap(b=>b.terms),input);assert.deepEqual(input,copy);
 for(const b of p.batches){assert.ok(b.query.length<=C.GOOGLE_LIMITS.queryChars);assert.ok(b.query.split(/\s+/u).length<=C.GOOGLE_LIMITS.queryWords);assert.ok(b.url.length<=C.GOOGLE_LIMITS.urlChars);assert.ok(b.query.endsWith('site:example.org -"وظائف" -"إعلان"'));}
});
test('Google fails oversized single terms or filter overhead without truncating input',()=>{
 for(const input of [['a'.repeat(321)],['"\\"'],['كلمة '.repeat(29)]]){const copy=[...input];assert.throws(()=>C.buildPlan(input,{platform:'google'}),/أطول|فارغة/);assert.deepEqual(input,copy);}
 assert.throws(()=>C.buildPlan(['بحث'],{platform:'google',googleExclude:'a'.repeat(320)}),/أطول/);assert.equal(C.buildPlan([],{platform:'google'}).batches.length,0);
 assert.throws(()=>C.buildPlan(Array.from({length:2001},(_,i)=>'بحث '+i),{platform:'google'}),/2000/);
});
test('Google backup restores options, templates, draft, session position, marks and samples',()=>{
 const options=C.normalizeOptions({platform:'google',googleBatchSize:2,googleMatch:'exact',googleSite:'example.org',googleExclude:'إعلان'}),p=C.buildPlan(terms,options),s=state(options);
 s.session={terms:p.terms,options,index:1,opened:[0,1],startedAt:'2026-12-06'};s.savedSessions=[{...s.session,id:'google-session',name:'بحث ويب',savedAt:'2026-12-06'}];s.samples=[C.validateSample({platform:'google',query:p.batches[1].query,label:'تجربة',reviewed:10,relevant:7})];
 const r=C.parseArchive(JSON.stringify(C.backupArchive(s))).state;
 for(const o of [r.options,r.categories[0].preset,r.session.options,r.savedSessions[0].options])assert.deepEqual(o,options);
 assert.equal(r.draft.platform,'google');assert.equal(r.session.index,1);assert.deepEqual(r.savedSessions[0].opened,[0,1]);assert.deepEqual(C.buildPlan(r.session.terms,r.session.options).batches,p.batches);
 assert.equal(C.searchUrl(r.samples[0].query,r.samples[0].type,r.samples[0].platform),p.batches[1].url);
 assert.deepEqual(C.parseArchive(JSON.stringify(C.webLibraryArchive(s.categories,['google-demo']))).categories[0].preset,options);
});
test('Google CSV and sample summaries retain destinations and distinguish platform contexts',()=>{
 const p=C.buildPlan(terms,{platform:'google'}),csv=C.planCSV(p);assert.ok(csv.includes('Google'));for(const b of p.batches)assert.ok(csv.includes(b.url));
 const samples=['x','youtube','tiktok','google'].map(platform=>C.validateSample({platform,label:'نفس الاسم',query:'بحث',reviewed:2,relevant:1}));assert.equal(C.summarizeSamples(samples).length,4);assert.ok(C.samplesSummaryCSV(C.summarizeSamples(samples)).includes('Google'));
});
test('changing Google options marks a session stale without rewriting its rounds',()=>{
 const p=C.buildPlan(terms,{platform:'google'}),s={terms:p.terms,options:p.options,index:0},copy=JSON.stringify(s);
 for(const changes of [{googleMatch:'exact'},{googleSite:'example.org'},{googleBatchSize:1},{googleExclude:'إعلان'},{platform:'youtube'}])assert.equal(C.isSessionStale(s,C.buildPlan(terms,{...p.options,...changes})),true);
 assert.equal(JSON.stringify(s),copy);assert.deepEqual(C.buildPlan(s.terms,s.options).batches,p.batches);
});
test('pre-Google X/video and archived list sessions keep captured query bytes and positions',()=>{
 const fixtures=require('./fixtures/pre-google-plans.json');assert.equal(fixtures.length,13);
 for(const f of fixtures){assert.deepEqual(C.buildPlan(f.terms,f.options).batches,f.batches);const s=state(f.options);s.draft=C.defaultDraft();s.session={terms:f.terms,options:f.options,index:f.batches.length-1,opened:[0],startedAt:'2026-12-01'};const r=C.parseArchive(JSON.stringify(C.backupArchive(s))).state;assert.deepEqual(C.buildPlan(r.session.terms,r.session.options).batches,f.batches);assert.equal(r.session.index,f.batches.length-1);assert.deepEqual(r.session.opened,[0]);}
});
test('Google preferences never leak into any old platform query',()=>{
 for(const f of require('./fixtures/pre-google-plans.json'))assert.deepEqual(C.buildPlan(f.terms,{...f.options,googleBatchSize:20,googleMatch:'exact',googleSite:'example.org',googleExclude:'إعلان'}).batches,f.batches);
});
test('Google review opening uses only the native search route and severs opener',()=>{
 const ref={opener:{}},calls=[],t=new C.XTab((...args)=>{calls.push(args);return ref;});assert.equal(t.navigate(C.searchUrl('بحث #وسم','latest','google')),true);assert.equal(ref.opener,null);assert.equal(calls[0][1],'_blank');
 for(const u of ['https://www.google.com.evil.test/search?q=a','https://www.google.com/url?q=a','https://user:pass@www.google.com/search?q=a','https://www.google.com/search?q=a#x','https://www.google.com/search?q='])assert.throws(()=>t.navigate(u),/رابط/);
});
test('Google generator keeps the shared JSON schema with web-specific guidance and empty accounts',()=>{
 const prompt=C.makePrompt({...C.defaultDraft(),platform:'google',topic:'تعليم الرياضيات'});assert.ok(prompt.includes('بحث ويب متخصص'));assert.ok(prompt.includes('Google'));assert.ok(prompt.includes('أعده قائمة فارغة'));assert.ok(prompt.includes('research-hunter-draft'));
 const shared=C.makePrompt({...C.defaultDraft(),topic:'تعليم'});assert.ok(shared.includes('المنصات الأربع'));assert.ok(shared.includes('Google'));
});
test('Google filter count ignores unrelated X settings and uses open words as baseline',()=>{
 const o=C.normalizeOptions({platform:'google',accounts:['math_demo'],exclude:'old',language:'ar'});assert.equal(C.countActiveFilters(o),0);assert.equal(C.countActiveFilters({...o,googleMatch:'exact',googleSite:'example.org',googleExclude:'إعلان'},'إضافة'),4);
});
