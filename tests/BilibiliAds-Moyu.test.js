'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const src=fs.readFileSync(path.join(__dirname,'../Scripts/BilibiliAds-Moyu.js'),'utf8');
const snippet=fs.readFileSync(path.join(__dirname,'../Rewrite/BilibiliAds-Moyu.snippet'),'utf8');
const APP='https://app.bilibili.com',API='https://api.bilibili.com',LIVE='https://api.live.bilibili.com';
function run(url,response) {
  const calls=[];
  vm.runInNewContext(src,{$request:{url},$response:response,$done:x=>calls.push(x),console:{log(){}}},{timeout:1000});
  assert.equal(calls.length,1);return calls[0];
}
function json(url,value) {
  const res=run(url,{statusCode:200,headers:{'content-type':'application/json'},body:JSON.stringify(value)});
  return res.body?JSON.parse(res.body):null;
}
test('splash and feed remove promotions, preserve JSON envelope and normal live/video',()=>{
  const old={code:0,data:{list:[{id:1}],show:[{id:1}],keep_ids:[1],config:{keep:true}}};
  assert.deepEqual(json(APP+'/x/v2/splash/list?x=1',old),{code:0,data:{list:[],show:[],keep_ids:[],config:{keep:true}}});
  const items=[{id:1,ad_info:{marked:true}},{id:2,card_goto:'ad_inline_eggs'},{id:3,banner_item:{}},{id:4,card_goto:'av'},{id:5,card_goto:'live'}];
  assert.deepEqual(json(APP+'/x/v2/feed/index', {code:0,data:{items}}).data.items,items.slice(3));
});
test('old /tab and real /tab/v2 preserve real entries and restore former menu ordering',()=>{
 const root={code:0,data:{tab:[{id:39,pos:1},{id:40,pos:2},{id:41,pos:3},{id:3502,pos:4},{id:3503,pos:5},{id:4197}],top:[{id:3500},{id:3510}],bottom:[{id:177},{id:179},{id:670},{id:3609},{id:181}],keep:true}};
 for(const suffix of ['/x/resource/show/tab','/x/resource/show/tab/v2?x=1']){
  const d=json(APP+suffix,root).data;
  assert.deepEqual(d.tab.map(x=>x.id),[39,40,3502,41,3503]);
  assert.deepEqual(d.top.map(x=>x.id),[3510]);
  assert.deepEqual(d.bottom.map(x=>x.id),[177,179,181]);assert.equal(d.keep,true);
 }
 assert.equal(json(APP+'/x/resource/show/tab/v2',{code:0,data:{tab:[{id:8888}],bottom:[{id:9999}]}}),null);
});
test('profile promotions filtered without changing entitlement; unknown sections preserved',()=>{
 const vip={type:0,status:0};const keep={items:[{id:8000},{id:8001}]};
 const root={code:0,data:{vip,vip_section:{x:1},sections_v2:[{items:[{id:396},{id:99999}],button:{ad:true}},keep]}};
 const result=json(APP+'/x/v2/account/mine',root);
 assert.deepEqual(result.data.vip,vip);
 assert.deepEqual(result.data.sections_v2[0].items,[{id:396}]);
 assert.deepEqual(result.data.sections_v2[1],keep);
 assert.ok(!('vip_section' in result.data));
});
test('search, PGC and live JSON only match narrow paths',()=>{
 const search=json(APP+'/x/v2/search/square',{code:0,data:{type:'hot',history:['synthetic'],modules:[]}});
 assert.equal(search.data.type,'history');assert.deepEqual(search.data.history,['synthetic']);
 const pgc=json(API+'/pgc/season/app/related/recommend?synthetic=1',{code:0,result:{cards:[{id:1,type:2},{id:2,type:1}]}});
 assert.deepEqual(pgc.result.cards,[{id:2,type:1}]);
 const room=json(LIVE+'/xlive/app-room/v1/index/getInfoByRoom',{code:0,data:{shopping_info:{is_show:1,keep:true},activity_banner_info:{x:1},new_tab_info:{outer_list:[{biz_id:33},{biz_id:2}]}}});
 assert.equal(room.data.shopping_info.is_show,0);assert.equal(room.data.shopping_info.keep,true);assert.equal(room.data.activity_banner_info,null);
 assert.deepEqual(room.data.new_tab_info.outer_list,[{biz_id:2}]);
});
test('comment, playback, gRPC, malformed JSON and nonzero HTTP status pass through',()=>{
 const body=JSON.stringify({code:0,data:{items:[{ad_info:{x:1}}]}});
 for(const url of [APP+'/bilibili.app.viewunite.v1.View/AIRelateAsync',APP+'/bilibili.app.viewunite.v1.View/PlayPause',APP+'/bilibili.main.community.reply.v1.Reply/MainList', 'https://grpc.biliapi.net/bilibili.main.community.reply.v1.Reply/MainList',APP+'/bilibili.main.community.reply.v2.Reply/SubjectDescription',APP+'/x/v2/reply/main',APP+'/x/v2/feed/index/unknown',APP+'/x/v2/account/myinfo']){
   assert.deepEqual(Object.keys(run(url,{statusCode:200,headers:{'content-type':'application/grpc'},body})),[]);
 }
 assert.deepEqual(Object.keys(run(APP+'/x/v2/feed/index',{statusCode:503,headers:{'content-type':'application/json'},body})),[]);
 assert.deepEqual(Object.keys(run(APP+'/x/v2/feed/index',{statusCode:200,headers:{'content-type':'application/json'},body:'invalid'})),[]);
});
test('snippet has no gRPC hostname or path and no competing rule; one local script source',()=>{
 const hostLine=snippet.split(/\r?\n/).find(x=>x.startsWith('hostname ='));
 assert.ok(!hostLine.includes('grpc.biliapi.net'));assert.ok(!hostLine.includes('*'));
 const lines=snippet.split(/\r?\n/).filter(x=>x.startsWith('^'));
 for(const line of lines) {
   assert.ok(!line.includes('bilibili\\.app\\.')&&!line.includes('Reply'));
   if(line.includes('script-response-body')) assert.ok(line.endsWith('/Scripts/BilibiliAds-Moyu.js'));
 }
 const re=lines.map(x=>new RegExp(x.split(' url ')[0]));
 for(const url of [APP+'/x/v2/feed/index',APP+'/x/resource/show/tab/v2',APP+'/x/v2/account/mine',API+'/pgc/season/player/ogv/cards']) assert.equal(re.filter(x=>x.test(url)).length,1);
 for(const url of [APP+'/bilibili.main.community.reply.v1.Reply/MainList',APP+'/bilibili.app.viewunite.v1.View/PlayPause','https://grpc.biliapi.net/bilibili.app.viewunite.v1.View/AIRelateAsync']) assert.equal(re.filter(x=>x.test(url)).length,0);
});
