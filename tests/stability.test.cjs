'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),C=require('../assets/core.js');
const draft=()=>({format:'research-hunter-draft',version:1,groups:{AR_PHRASES:[{term:'بحث متخصص',note:'ملاحظة ```json``` فيها "اقتباس" ومسار C:\\notes\\file',sourceUrl:'https://example.org/a_b'}]},accounts:[],exclusions:[]});
const state=()=>({version:1,categories:[{id:'math',title:'رياضيات',terms:['تعليم الرياضيات']}],selected:['math'],options:C.normalizeOptions(),draft:C.defaultDraft(),session:null,savedSessions:[],samples:[]});

test('JSON fences respect quoted backticks with both surrounding prose and escaped quotes',()=>{
 const json=JSON.stringify(draft(),null,2),expected=C.parseResponse(json);
 for(const prefix of ['', 'مقدمة\n'])for(const suffix of ['', '\nخاتمة'])for(const tag of ['json','JSON',''])assert.deepEqual(C.parseResponse(prefix+'```'+tag+'\n'+json+'\n```'+suffix),expected);
 assert.deepEqual(C.parseResponse('```json\n'+json),expected);
});
test('fenced copied JSON keeps its notes, repaired URLs and HTML whitespace behavior',()=>{
 const d=draft(),raw=JSON.stringify(d,null,2).replace('https://example.org/a_b','https\\://example\\.org/a\\_b').replace(/\n/g,'\\\\\\\n').replace(/^  /gm,'&#x20;&#x20;');
 const r=C.parseResponse('مقدمة\n```json\n'+raw+'\n```\nخاتمة');assert.equal(r.evidence[0].note,d.groups.AR_PHRASES[0].note);assert.equal(r.evidence[0].sourceUrl,'https://example.org/a_b');assert.ok(r.copyCleanup>0);assert.ok(r.copySpacingCleanup>0);assert.equal(r.copyUrlCleanup,1);
});
test('fences never mask extra JSON objects, missing syntax, or an unterminated string',()=>{
 const json=JSON.stringify(draft());for(const body of [json+'\n'+json,json.slice(0,-1),json.replace('بحث متخصص','بحث "خطأ" متخصص')])assert.throws(()=>C.parseResponse('```json\n'+body+'\n```\nخاتمة'));
 assert.throws(()=>C.parseResponse('x'.repeat(150001)),/طويلة/);
});
test('near-limit whitespace and repeated fence input finish under a bounded VM execution',()=>{
 const src=fs.readFileSync(path.join(__dirname,'../assets/core.js'),'utf8'),d=draft();d.groups.AR_PHRASES[0].note=' '.repeat(130000)+'نهاية';
 const input='```json\n'+JSON.stringify(d)+'\n```\nخاتمة';
 const result=vm.runInNewContext(src+'\nmodule.exports.parseResponse(input)',{module:{exports:{}},URL,URLSearchParams,input},{timeout:2000});assert.equal(result.groups.AR_PHRASES[0],'بحث متخصص');
 assert.throws(()=>vm.runInNewContext(src+'\nmodule.exports.parseResponse(input)',{module:{exports:{}},URL,URLSearchParams,input:'x '+'```{'.repeat(35000)},{timeout:2000}),e=>e.code!=='ERR_SCRIPT_EXECUTION_TIMEOUT');
});
test('local draft repairs preserve library, topic, other metadata and original raw data',()=>{
 for(const field of ['platform','language','mode','target','precision']){
  const s=state();s.draft[field]='broken';s.draft.topic='موضوع محفوظ';const raw=JSON.stringify(s),data=new Map([['research-hunter-general.v1',raw]]),r=new C.StorageManager({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).read();
  assert.equal(r.blocked,false);assert.equal(r.state.categories[0].id,'math');assert.equal(r.state.draft.topic,'موضوع محفوظ');assert.equal(r.state.draft[field],C.defaultDraft()[field]);assert.ok(r.warning.includes('المسودة'));assert.equal(JSON.parse(data.get('research-hunter-general.v1.recovery'))[0].raw,raw);
  assert.throws(()=>C.parseArchive(JSON.stringify({format:'research-hunter-general-backup',version:1,categories:s.categories,state:s})),/مسودة|المولّد/);
 }
});
test('prototype lookup names cannot leak native function source into generated prompts',()=>{
 const p=C.makePrompt({...C.defaultDraft(),topic:'علوم',language:'__proto__',mode:'toString',target:'constructor',precision:'valueOf'});assert.ok(!p.includes('function '));assert.ok(p.includes('AR_PHRASES'));assert.ok(p.includes('EN_HASHTAGS'));
});
test('inactive invalid groups recover independently without erasing valid preferences',()=>{
 const base=C.normalizeOptions({platform:'google',googleSite:'ksu.edu.sa',googleBatchSize:9,videoBatchSize:7,accounts:['demo']});
 const r=C.recoverInactiveOptions({...base,platform:'youtube',googleSite:'bad/path'},base);assert.deepEqual(r.repaired,['Google']);assert.equal(r.options.googleSite,'ksu.edu.sa');assert.equal(r.options.videoBatchSize,7);assert.deepEqual(r.options.accounts,['demo']);
 const active=C.recoverInactiveOptions({...base,googleSite:'bad/path'},base);assert.deepEqual(active.repaired,[]);assert.throws(()=>C.normalizeOptions(active.options),/نطاق/);
 assert.equal(C.recoverInactiveOptions({...base,platform:'google',accounts:'bad!'},base).options.accounts[0],'demo');
});
test('reset applies only to current platform and remains usable with invalid active/hidden fields',()=>{
 const b=C.normalizeOptions({platform:'x',googleSite:'ksu.edu.sa',googleBatchSize:9,videoBatchSize:7,accounts:['demo'],exclude:'قديم'});
 const x=C.resetSearchOptions(b,b);assert.equal(x.googleSite,'ksu.edu.sa');assert.equal(x.googleBatchSize,9);assert.equal(x.videoBatchSize,7);assert.deepEqual(x.accounts,[]);
 const g=C.resetSearchOptions({...b,platform:'google',googleSite:'bad/path',accounts:'bad!'},b);assert.equal(g.googleSite,'');assert.equal(g.googleBatchSize,4);assert.equal(g.videoBatchSize,7);assert.deepEqual(g.accounts,['demo']);
 const v=C.resetSearchOptions({...b,platform:'tiktok',googleSite:'bad/path'},b);assert.equal(v.videoBatchSize,1);assert.equal(v.googleSite,'ksu.edu.sa');
});
test('merging deduplicates account evidence before capacity and preserves original priority',()=>{
 const a=Array.from({length:20},(_,i)=>({handle:'user_'+i,note:'original'})),b=[...a.slice(0,15),...Array.from({length:5},(_,i)=>({handle:'fresh_'+i}))];
 const result=C.mergeCategories([{id:'a',title:'بحث',terms:['أ'],accountSources:a}],[{id:'b',title:'بحث',terms:['ب'],accountSources:b}]).categories[0];assert.equal(result.accountSources.length,25);assert.equal(result.accountSources[0].note,'original');
});
test('title truncation never splits an emoji surrogate pair while preserving unit limits',()=>{
 for(let n=0;n<=6;n++){const text='abc🔬xyz';assert.ok(C.sliceSafe(text,n).isWellFormed());assert.ok(C.sliceSafe(text,n).length<=n);}
 const title='a'.repeat(60)+'🔬bbb',r=C.mergeCategories([{id:'a',title,language:'ar',terms:['أ']}],[{id:'b',title,language:'en',terms:['b']}]);assert.ok(r.categories[1].title.isWellFormed());assert.ok(r.categories[1].title.length<=65);
});
test('Google domains accept Arabic IDN while rejecting control characters and malformed boundaries',()=>{
 assert.equal(C.normalizeOptions({googleSite:'موقع.السعودية'}).googleSite,new URL('https://موقع.السعودية').hostname);
 for(const googleSite of ['exam\nple.org','\nexample.org','example.org?','example.org#',('a'.repeat(60)+'.').repeat(5)+'com'])assert.throws(()=>C.normalizeOptions({googleSite}),/نطاق/);
});
test('source and notes types remain strict; blank sample IDs become distinct usable IDs',()=>{
 for(const v of [[],['https://example.org'],{},false,0])assert.throws(()=>C.sourceUrl(v),/نص|رابط/);
 assert.throws(()=>C.normalizeAccountSources([{handle:'demo',note:{}}]),/الحساب/);const payload=draft();payload.groups.AR_PHRASES[0].note={};const parsed=C.parseResponse(JSON.stringify(payload));assert.equal(parsed.invalid,1);assert.ok(!parsed.evidence.some(e=>e.note==='[object Object]'));
 const input={id:' ',label:'تجربة',query:'بحث',reviewed:1,relevant:1};const a=C.validateSample(input),b=C.validateSample(input);assert.ok(a.id);assert.notEqual(a.id,b.id);assert.throws(()=>C.validateSample({...input,note:{}}),/ملاحظة/);
});
test('review queries normalize terms without changing archived sample replay URLs',()=>{
 assert.equal(new URL(C.reviewTermUrl('a) OR site:evil.test (b',{platform:'google'})).searchParams.get('q'),'"a)" "OR" "site:evil.test" "(b"');assert.equal(new URL(C.reviewTermUrl('رجال الفجر',{platform:'google',googleMatch:'exact'})).searchParams.get('q'),'"رجال الفجر"');
 for(const platform of ['x','youtube','tiktok','google'])assert.throws(()=>C.reviewTermUrl('""',{platform}),/فارغة/);
 const sample=C.validateSample({platform:'google',query:'legacy OR site:example.org',label:'قديمة',reviewed:1,relevant:1});assert.equal(new URL(C.searchUrl(sample.query,sample.type,sample.platform)).searchParams.get('q'),sample.query);
});
test('CSV export neutralizes control and full-width formula prefixes without changing storage values',()=>{
 for(const value of ['=1+1','\t=1+1','\x00=1+1','\rtext','\ntext','＝1+1','＋1','－2','＠SUM(A1)'])assert.ok(C.csvCell(value).startsWith('"\''));assert.equal(C.csvCell('بحث، "علم"'),'"بحث، ""علم"""');
});
test('theme storage events update appearance while ignoring unrelated library events',()=>{
 const values=new Map(),events=new Map(),html={dataset:{}},window={localStorage:{getItem:k=>values.get(k)??null},matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener:(name,fn)=>events.set(name,fn)};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/theme.js'),'utf8'),{window,document:{documentElement:html,querySelector:()=>null}});
 values.set('research-hunter-general.v1.theme','dark');events.get('storage')({key:'research-hunter-general.v1'});assert.equal(html.dataset.theme,'light');events.get('storage')({key:'research-hunter-general.v1.theme'});assert.equal(html.dataset.theme,'dark');values.clear();events.get('storage')({key:null});assert.equal(html.dataset.theme,'light');
});
