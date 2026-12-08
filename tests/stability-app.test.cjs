'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),C=require('../assets/core.js');
const source=fs.readFileSync(path.join(__dirname,'../assets/app.js'),'utf8');
function environment(options,draft={}){
 const listeners=new Map(),fields=new Map(),messages=[],ctx=vm.createContext({C,state:{version:1,categories:[{id:'old',title:'قديم',language:'ar',terms:['أ']}],selected:['old'],extra:'إضافة قديمة',options,draft:{...C.defaultDraft(),...draft}},lastValidOptions:C.normalizeOptions({platform:options.platform,accounts:['demo'],googleSite:'ksu.edu.sa',videoBatchSize:7}),resumedSessionName:'',location:{hash:'generator'},syncSearchFields(){},renderPlan(){},scheduleSave(){},changed:m=>messages.push(m),toast:m=>messages.push(m),generatedCategories:()=>[{id:'new',title:'جديد',language:'ar',terms:['ب']}],$:id=>{if(!fields.has(id))fields.set(id,{value:'',type:'text',addEventListener:(kind,fn)=>listeners.set(id+':'+kind,fn)});return fields.get(id)}});
 vm.runInContext(source.slice(source.indexOf('  function saveGenerated('),source.indexOf('  function openImport()')),ctx);
 const reset=source.slice(source.indexOf("  $('resetFilters').addEventListener"),source.indexOf("\n  $('categoryFilter')"));vm.runInContext(reset,ctx);
 return{ctx,listeners,messages,fields};
}
test('actual generator function keeps selected video batching and independent Google/X preferences',()=>{
 const opts=C.normalizeOptions({platform:'youtube',videoBatchSize:7,googleSite:'example.org',googleExclude:'google',exclude:'x'}),e=environment(opts,{platform:'youtube'});vm.runInContext('saveGenerated(true)',e.ctx);assert.equal(e.ctx.state.options.videoBatchSize,7);assert.equal(e.ctx.state.options.googleSite,'example.org');assert.equal(e.ctx.state.options.googleExclude,'google');assert.equal(e.ctx.state.options.exclude,'x');assert.equal(e.ctx.state.categories.length,2);
});
test('shared generator sends exclusions to currently selected Google and retains the previous session',()=>{
 const e=environment(C.normalizeOptions({platform:'google'}),{platform:'all',useExclusions:true,exclusions:['وظائف']});e.ctx.state.session={id:'unchanged'};vm.runInContext('saveGenerated(true)',e.ctx);assert.equal(e.ctx.state.options.googleExclude,'وظائف');assert.equal(e.ctx.state.session.id,'unchanged');
});

test('generator add-and-search explicitly returns to category mode and preserves direct text',()=>{
 const e=environment(C.normalizeOptions({platform:'google'}));e.ctx.state.inputMode='direct';e.ctx.state.directTerms='بحث شخصي محفوظ';vm.runInContext('saveGenerated(true)',e.ctx);assert.equal(e.ctx.state.inputMode,'categories');assert.equal(e.ctx.state.directTerms,'بحث شخصي محفوظ');assert.deepEqual(Array.from(e.ctx.state.selected),['new']);
});
test('generator validation failure leaves categories, selection, extra text and options intact',()=>{
 const e=environment({...C.normalizeOptions({platform:'google'}),googleSite:'bad/path'},{platform:'all'}),before=JSON.stringify(e.ctx.state);vm.runInContext('saveGenerated(true)',e.ctx);assert.equal(JSON.stringify(e.ctx.state),before);assert.ok(e.messages[0].includes('نطاق'));
});
test('generator can recover a broken inactive group when targeting another platform',()=>{
 const e=environment({...C.normalizeOptions({platform:'google'}),googleSite:'bad/path'},{platform:'youtube'});vm.runInContext('saveGenerated(true)',e.ctx);assert.equal(e.ctx.state.options.platform,'youtube');assert.equal(e.ctx.state.options.googleSite,'ksu.edu.sa');assert.equal(e.ctx.state.categories.length,2);
});
test('actual reset handler preserves valid preferences in the other platform groups',()=>{
 const e=environment(C.normalizeOptions({platform:'x',googleSite:'example.org',googleBatchSize:9,videoBatchSize:7}));e.listeners.get('resetFilters:click')();assert.equal(e.ctx.state.options.googleSite,'example.org');assert.equal(e.ctx.state.options.googleBatchSize,9);assert.equal(e.ctx.state.options.videoBatchSize,7);assert.equal(e.ctx.state.extra,'');
});
test('actual platform change handler restores only invalid inactive fields and preserves session context',()=>{
 const e=environment({...C.normalizeOptions({platform:'google',videoBatchSize:7}),googleSite:'bad/path'});e.ctx.state.session={terms:['أ'],options:C.normalizeOptions({platform:'google'}),index:0};const before=JSON.stringify(e.ctx.state.session);
 vm.runInContext(source.slice(source.indexOf('  const searchFields ='),source.indexOf('  function syncSearchFields')),e.ctx);
 const start=source.indexOf("  for (const [field, name] of Object.entries(searchFields)) $(field).addEventListener('change'");vm.runInContext(source.slice(start,source.indexOf('  // Text filters',start)),e.ctx);
 e.fields.get('searchPlatform').value='youtube';e.listeners.get('searchPlatform:change')();assert.equal(e.ctx.state.options.platform,'youtube');assert.equal(e.ctx.state.options.googleSite,'ksu.edu.sa');assert.equal(e.ctx.state.options.videoBatchSize,7);assert.equal(JSON.stringify(e.ctx.state.session),before);assert.ok(e.messages.some(m=>m.includes('Google')));
});
