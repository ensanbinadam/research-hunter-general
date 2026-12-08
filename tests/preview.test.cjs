'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),http=require('node:http'),path=require('node:path');
test('local preview serves only runtime paths and rejects raw traversal before URL normalization',async t=>{
 const child=spawn(process.execPath,[path.join(__dirname,'../scripts/serve.cjs')],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});t.after(()=>child.kill());
 const port=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('Preview did not start')),5000);child.stdout.on('data',data=>{output+=data;const match=output.match(/127\.0\.0\.1:(\d+)/);if(match){clearTimeout(timer);resolve(Number(match[1]));}});child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);reject(Error('Preview exited: '+code));});});
 const request=(url,method='GET')=>new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port,path:url,method},res=>{let body='';res.on('data',chunk=>body+=chunk);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});req.once('error',reject);req.end();});
 for(const file of ['/','/index.html','/assets/core.js','/manifest.webmanifest','/samples/research-draft-demo.json']){const r=await request(file);assert.equal(r.status,200);assert.equal(r.headers['x-frame-options'],'DENY');assert.equal(r.headers['referrer-policy'],'no-referrer');}
 for(const url of ['/package.json','/scripts/serve.cjs','/.openai/hosting.json','/tests/core.test.cjs','/%2e%2e/package.json','/assets/%2e%2e/package.json','/assets/..%5cpackage.json'])assert.equal((await request(url)).status,403,url);
 assert.equal((await request('/index.html%00.txt')).status,400);assert.equal((await request('/assets/missing.js')).status,404);assert.equal((await request('/','POST')).status,405);assert.equal((await request('/','HEAD')).body,'');
});
