'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../assets/core.js');
const draft=changes=>({...C.defaultDirectPromptDraft(),topic:'الذكاء الاصطناعي في التعليم',...changes});
const base=()=>C.validateState({version:1,categories:[],selected:[],options:{platform:'google'},draft:C.defaultDraft(),directTerms:'نص مستقل',directPromptDraft:draft()});
test('direct prompt defaults and empty topic validation',()=>{
 const d=C.defaultDirectPromptDraft();assert.equal(d.language,'both');assert.equal(d.count,'100');assert.equal(d.kind,'both');assert.equal(d.platform,'all');assert.equal(d.strategy,'both');assert.throws(()=>C.buildDirectSearchPrompt(d),/الموضوع|موضوع/);assert.throws(()=>C.buildDirectSearchPrompt(draft({topic:'  \n '})),/موضوع/);
});
test('Arabic English and bilingual topics are included as safe data without executing content',()=>{
 for(const topic of ['الطاقة المتجددة','Cybersecurity','البرمجة التفاعلية Interactive coding','<script>alert(1)</script>']){const p=C.buildDirectSearchPrompt(draft({topic}));assert.ok(p.includes(topic));assert.match(p,/كتلة شيفرة نصية واحدة فقط/);assert.match(p,/500 حرف/);}
});
test('all language options including custom and automatic topic languages are honored',()=>{
 for(const language of ['ar','en','both','multi','custom'])assert.ok(C.buildDirectSearchPrompt(draft({language,customLanguage:'الإسبانية واليابانية'})).length>1000);
 assert.match(C.buildDirectSearchPrompt(draft({language:'custom',customLanguage:'日本語'})),/日本語/);assert.throws(()=>C.buildDirectSearchPrompt(draft({language:'custom'})),/اللغة المخصصة/);
});
test('phrase hashtag and mixed outputs each have an explicit contract',()=>{
 assert.match(C.buildDirectSearchPrompt(draft({kind:'phrases'})),/عبارات بحث فقط دون هاشتاقات/);assert.match(C.buildDirectSearchPrompt(draft({kind:'hashtags'})),/هاشتاقات فقط دون عبارات/);assert.match(C.buildDirectSearchPrompt(draft()),/عبارات وهاشتاقات معًا/);
});
test('platform targeting affects prompt alone and supports the four engines',()=>{
 const s=base(),before=JSON.stringify(s.options);
 for(const platform of ['all','x','youtube','tiktok','google']){s.directPromptDraft=draft({platform});assert.ok(C.buildDirectSearchPrompt(s.directPromptDraft).includes(platform==='all'?'جميع المنصات':C.platformLabel(platform)));assert.equal(JSON.stringify(s.options),before);assert.equal(s.directTerms,'نص مستقل');}
});
test('generation collection and combined strategies never claim verified popularity',()=>{
 assert.match(C.buildDirectSearchPrompt(draft({strategy:'generate'})),/لا تعرض الاقتراحات باعتبارها متداولة/);
 for(const strategy of ['collect','both']){const p=C.buildDirectSearchPrompt(draft({strategy}));assert.match(p,/بالبحث عبر الإنترنت|بالبحث|البحث عبر الإنترنت/);assert.match(p,/لا تختلق شواهد أو إحصاءات/);assert.match(p,/خارج الكتلة/);}
});
test('all predefined totals and strict custom bounds are supported without per-section multiplication',()=>{
 for(const count of ['25','50','75','100','150','200','300','500']){const p=C.buildDirectSearchPrompt(draft({count}));assert.match(p,new RegExp('"العدد_الإجمالي_المستهدف": '+count));assert.ok(p.includes('لا تتجاوز '+count+' مصطلحًا إجمالًا'));}
 for(const customCount of ['1','2000'])assert.ok(C.buildDirectSearchPrompt(draft({count:'custom',customCount})).includes('لا تتجاوز '+customCount+' مصطلحًا إجمالًا'));
 for(const customCount of ['','0','2001','-5','1.5','2e2','Infinity','abc'])assert.throws(()=>C.buildDirectSearchPrompt(draft({count:'custom',customCount})),/2000/);
 assert.match(C.buildDirectSearchPrompt(draft()),/إجمالي جميع المصطلحات معًا/);assert.match(C.buildDirectSearchPrompt(draft()),/لا تستكمل العدد بحشو/);
});
test('details exclusions and mandatory plain output constraints appear in the generated prompt',()=>{
 const p=C.buildDirectSearchPrompt(draft({details:'مدارس المملكة في 2026',exclude:'الدعاية والإعلانات'}));for(const s of ['مدارس المملكة في 2026','الدعاية والإعلانات','لا تستخدم JSON أو CSV أو جداول','لا تكرر المصطلحات','OR أو AND','الشرطة السفلية','لا تقسّم الإجابة','لا روابط أو شروحات','لا تخترع حقائق','مستقلًا بذاته','سياقًا كافيًا','التمييز بين الفصل الدراسي وفصل من كتاب','بعد إزالة التكرار','النوع واللغة المختارين'])assert.ok(p.includes(s),s);
});
test('draft signature marks changed inputs stale while preserving user edits in output',()=>{
 const d=draft();d.prompt=C.buildDirectSearchPrompt(d);d.generatedFor=C.directPromptSignature(d);assert.equal(d.generatedFor,C.directPromptSignature(d));d.prompt+='\nتحرير يدوي';assert.equal(d.generatedFor,C.directPromptSignature(d));d.count='25';assert.notEqual(d.generatedFor,C.directPromptSignature(d));
});
test('new prompt draft survives full backup and local storage independently from legacy generator and direct input',()=>{
 const s=base();s.draft.topic='موضوع المولّد القديم';s.directPromptDraft.prompt=C.buildDirectSearchPrompt(s.directPromptDraft);s.directPromptDraft.generatedFor=C.directPromptSignature(s.directPromptDraft);const map=new Map(),store=new C.StorageManager({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)});assert.equal(store.save(s).ok,true);const restored=C.parseArchive(JSON.stringify(C.backupArchive(store.read().state))).state;assert.equal(restored.directTerms,'نص مستقل');assert.equal(restored.draft.topic,'موضوع المولّد القديم');assert.deepEqual(restored.directPromptDraft,s.directPromptDraft);
});
test('legacy state defaults new draft safely and corrupted local draft preserves its original in recovery',()=>{
 const s=base();delete s.directPromptDraft;assert.deepEqual(C.validateState(s).directPromptDraft,C.defaultDirectPromptDraft());s.directPromptDraft={language:'other',topic:'احتفظ بالأصل'};assert.throws(()=>C.validateState(s));const raw=JSON.stringify(s),map=new Map([['research-hunter-general.v1',raw]]),store=new C.StorageManager({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)});const read=store.read();assert.equal(read.blocked,false);assert.equal(read.state.directTerms,s.directTerms);assert.match(read.warning,/برومبت البحث المباشر/);assert.equal(JSON.parse(store.raw().recovery)[0].raw,raw);
});
test('strict draft import rejects unexpected types overlong text and unsupported enums',()=>{
 for(const value of [null,[],{topic:7},{details:'x'.repeat(6001)},{count:'999'},{kind:'constructor'},{strategy:'toString'},{platform:'telegram'},{prompt:'x'.repeat(25001)}])assert.throws(()=>C.validateDirectPromptDraft(value));
});
test('a representative AI output pastes unchanged into all four platform planners with deduplication',()=>{
 const terms='تعليم الرياضيات\n#تعليم_الرياضيات\nMathematics education\n#MathEducation\nتعليم الرياضيات';for(const platform of ['x','youtube','tiktok','google']){const s=base();s.inputMode='direct';s.directTerms=terms;s.options=C.normalizeOptions({platform,videoBatchSize:2});const p=C.buildSearchPlan(s);assert.equal(p.terms.length,4);assert.equal(p.duplicates,1);assert.deepEqual(p.batches.flatMap(b=>b.terms),p.terms);}
});

test('actual clipboard helper handles success fallback and failure without an unhandled rejection',async()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'../assets/app.js'),'utf8'),code=source.slice(source.indexOf('  async function copy('),source.indexOf('  function route()'));
 for(const mode of ['success','fallback','failure']){const messages=[],writes=[],ctx=vm.createContext({navigator:{clipboard:{async writeText(text){if(mode!=='success')throw Error('denied');writes.push(text);}}},toast:text=>messages.push(text),node:()=>({value:'',select(){},remove(){}}),document:{body:{append(){}},execCommand(){if(mode==='failure')throw Error('blocked');return true;}}});vm.runInContext(code,ctx);const p=C.buildDirectSearchPrompt(draft());ctx.text=p;await vm.runInContext('copy(text)',ctx);if(mode==='success')assert.deepEqual(writes,[p]);assert.match(messages[0],mode==='failure'?/حدّد النص وانسخه يدويًا/:/تم نسخ/);}
});
