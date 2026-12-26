'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), zlib=require('node:zlib');
const source=fs.readFileSync(path.join(__dirname,'../Scripts/BilibiliAdsV2.js'),'utf8');
const APP='https://app.bilibili.com', GRPC='https://grpc.biliapi.net', service='/bilibili.app.viewunite.v1.View/';
const cat=(...v)=>Buffer.concat(v.flat()), str=x=>Buffer.from(x,'utf8');
function vi(n){const a=[];do{let v=n%128;n=Math.floor(n/128);a.push(v+(n?128:0));}while(n);return Buffer.from(a);}
const v=(n,x)=>cat(vi(n*8),vi(x)), b=(n,x)=>cat(vi(n*8+2),vi(x.length),x);
const TYPE='type.googleapis.com/bilibili.ad.v1.SourceContentDto', CONTROL='type.googleapis.com/bilibili.ad.v1.AdsControlDto';
const any=(type,x)=>cat(b(1,str(type)),b(2,x)), ad=any(TYPE,cat(v(2,1),b(9,str('synthetic ad')))), normal=any(TYPE,b(8,str('normal')));
const card=(type,x)=>cat(v(1,type),b(6,b(2,x)),b(78,str('keep')));
const good=card(1,normal), paid=card(5,ad), unknown=card(5,normal);
const control=any(CONTROL,v(1,1));
const cm=cat(b(2,control),b(5,b(1,ad)));
function mod(items,type=28){return cat(v(1,type),b(22,cat(items.map(x=>b(1,x)),b(2,str('pagination')))));}
function frame(data,flag=0){const payload=flag===1?zlib.gzipSync(data):data;const head=Buffer.alloc(5);head[0]=flag;head.writeUInt32BE(payload.length,1);return cat(head,payload);}
const trailer=frame(str('grpc-status: 0\r\n'),128);
function unframe(buf){const out=[];for(let i=0;i<buf.length;){const flag=buf[i],size=buf.readUInt32BE(i+1),raw=buf.subarray(i,i+5+size),data=raw.subarray(5);out.push({flag,raw,data:flag===1?zlib.gunzipSync(data):data});i+=raw.length;}return out;}
function invoke(url,response){const calls=[];vm.runInNewContext(source,{$request:{url},$response:response,$done:x=>calls.push(x),ArrayBuffer,Uint8Array,DataView,TextDecoder,TextEncoder,console:{log(){}}},{timeout:3000});assert.equal(calls.length,1);return calls[0];}
function binary(url,input,status='0'){const result=invoke(url,{statusCode:200,headers:{'content-type':'application/grpc','grpc-status':status,'grpc-encoding':'gzip'},bodyBytes:Uint8Array.from(input).buffer});return result.bodyBytes?Buffer.from(result.bodyBytes):null;}
function json(url,root){let r=invoke(url,{body:JSON.stringify(root),statusCode:200,headers:{'content-type':'application/json'}});return r.body?JSON.parse(r.body):null;}
test('AIRelate removes complete confirmed CM, only ad card; normal and unknown cards, other modules and trailer remain',()=>{
const other=mod([paid],99), keep=b(3,str('unchanged'));const before=cat(b(1,cm),b(2,cat(b(1,mod([good,paid,unknown])),b(1,other))),keep);
const expected=cat(b(2,cat(b(1,mod([good,unknown])),b(1,other))),keep);
for(const flag of [0,1]){const input=cat(frame(before,flag),trailer),out=binary(APP+service+'AIRelateAsync',input);assert.ok(out);const f=unframe(out);assert.equal(f[0].flag,flag);assert.deepEqual(f[0].data,expected);assert.deepEqual(f[1].raw,trailer);assert.equal(binary(APP+service+'AIRelateAsync',out),null);}
});
test('mixed CM preserves nonad and unknown fields, only removes positively identified ad entry',()=>{
const m=cat(b(2,control),b(5,b(1,ad)),b(5,b(1,normal)),b(99,str('unknown')));
const expected=cat(b(2,control),b(5,b(1,normal)),b(99,str('unknown')));
const out=binary(APP+service+'AIRelateAsync',frame(b(1,m)));assert.deepEqual(unframe(out)[0].data,b(1,expected));
});
test('View reply tab remains byte-for-byte, intro only loses ad and CM, RelatesFeed preserves pagination',()=>{
const reply=cat(v(1,2),b(3,cat(b(1,str('synthetic reply metadata')),b(2,str('title')))));
const intro=x=>cat(v(1,1),b(2,cat(b(1,str('intro')),b(2,mod(x)))));
const before=cat(b(2,str('arc')),b(5,cat(b(1,intro([good,paid])),b(1,reply))),b(7,cat(b(2,control),b(3,ad))));
const expected=cat(b(2,str('arc')),b(5,cat(b(1,intro([good])),b(1,reply))));
let out=binary(APP+service+'View',frame(before));assert.deepEqual(unframe(out)[0].data,expected);
out=binary(APP+service+'RelatesFeed',frame(cat(b(1,good),b(1,paid),b(2,str('cursor')))));assert.deepEqual(unframe(out)[0].data,cat(b(1,good),b(2,str('cursor'))));
});
test('Pause requires positively typed ad and valid success; all errors and normal payloads pass through',()=>{
const p=cat(v(1,1),b(2,v(1,1)),b(3,b(1,b(1,ad))));
const input=cat(frame(p,1),trailer);let out=binary(APP+service+'PlayPause',input);assert.deepEqual(unframe(out)[0].raw,Buffer.alloc(5));assert.deepEqual(unframe(out)[1].raw,trailer);
assert.equal(binary(GRPC+service+'PlayPause',input,'2'),null);assert.equal(binary(APP+service+'PlayPause',Buffer.from('HTTP/1.1 503')),null);
assert.equal(binary(APP+service+'PlayPause',frame(v(1,1))),null);
});
test('Comment, danmaku, unrelated endpoints and malformed bodies remain untouched',()=>{
const input=frame(cat(b(1,cm),b(2,mod([paid]))));
for(const url of [APP+'/bilibili.main.community.reply.v1.Reply/MainList',GRPC+'/bilibili.main.community.reply.v1.Reply/DetailList',APP+'/bilibili.main.community.reply.v2.Reply/SubjectDescription',APP+'/bilibili.community.service.dm.v1.DM/DmView',APP+service+'View/child','https://app.bilibili.com.bad'+service+'AIRelateAsync'])assert.equal(binary(url,input),null);
assert.equal(binary(APP+service+'AIRelateAsync',Buffer.from([1,0,0,0,9])),null);
assert.equal(binary(APP+service+'AIRelateAsync',input,'2'),null);
});
test('Navigation v2 uses real IDs, profile cleanup retains membership and known entries, JSON feed preserves normal cards',()=>{
const root={code:0,data:{tab:[{id:39,pos:1},{id:40,pos:2},{id:41,pos:3},{id:3502,pos:4},{id:3503,pos:5},{id:4197,pos:6}],top:[{id:3500},{id:3510}],bottom:[{id:177},{id:179},{id:670},{id:3609},{id:181}],keep:true}};
for(const p of ['/x/resource/show/tab','/x/resource/show/tab/v2?x=1']){const d=json(APP+p,root).data;assert.deepEqual(d.tab.map(x=>x.id),[39,40,3502,41,3503]);assert.deepEqual(d.top.map(x=>x.id),[3510]);assert.deepEqual(d.bottom.map(x=>x.id),[177,179,181]);assert.equal(d.keep,true);}
const mine={code:0,data:{vip:{status:0,type:0},vip_section:{ad:true},sections_v2:[{items:[{id:396},{id:9999}],button:{ad:true}}]}};
const out=json(APP+'/x/v2/account/mine',mine);assert.deepEqual(out.data.vip,mine.data.vip);assert.deepEqual(out.data.sections_v2[0].items,[{id:396}]);assert.ok(!('vip_section' in out.data));
const feed={code:0,data:{items:[{id:1,ad_info:{is_ad:true}},{id:2,card_goto:'av'},{id:3,card_goto:'ad_inline_eggs'}]}};
assert.deepEqual(json(APP+'/x/v2/feed/index?x=1',feed).data.items,[{id:2,card_goto:'av'}]);
assert.equal(json(APP+'/x/v2/reply/main',mine),null);
});
test('Both snippets are non-overlapping for representative endpoints, comments excluded, compatibility omits grpc host',()=>{
for(const name of ['BilibiliAdsV2.snippet','BilibiliAdsV2-Compat.snippet']){
const raw=fs.readFileSync(path.join(__dirname,'../Rewrite',name),'utf8'), lines=raw.split(/\r?\n/).filter(x=>x.startsWith('^')), regexes=lines.map(x=>new RegExp(x.split(' url ')[0]));
const count=url=>regexes.filter(r=>r.test(url)).length;
for(const url of [APP+service+'View',APP+service+'AIRelateAsync',APP+service+'PlayPause',APP+'/x/resource/show/tab/v2?x=1',APP+'/x/v2/feed/index/story',APP+'/x/v2/account/mine'])assert.equal(count(url),1);
for(const url of [APP+'/bilibili.main.community.reply.v1.Reply/MainList',GRPC+'/bilibili.main.community.reply.v1.Reply/DetailList',APP+'/bilibili.main.community.reply.v2.Reply/SubjectDescription'])assert.equal(count(url),0);
assert.equal(count(GRPC+service+'PlayPause'),name.includes('Compat')?0:1);
}
});
