'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), path=require('node:path'),zlib=require('node:zlib');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const scripts=Object.fromEntries(['Panel','UI','Video'].map(k=>[k,new vm.Script(read('Scripts/BiliAssistant'+k+'.js'))]));
const snippet=read('Rewrite/BiliAssistant.snippet');
const rules=snippet.split(/\r?\n/).filter(l=>l.startsWith('^')).map(l=>[new RegExp(l.split(' url ')[0]),l.split(' url ')[1]]);
const app='https://app.bilibili.com',base=app+'/qx-bili-assistant/',view=app+'/bilibili.app.viewunite.v1.View/';
const match=url=>rules.filter(([re])=>re.test(url)).map(x=>x[1]);
const cat=(...arr)=>Buffer.concat(arr.flat()),vi=n=>n<128?Buffer.of(n):cat(Buffer.of((n%128)|128),vi(Math.floor(n/128)));
const num=(k,n)=>cat(vi(k*8),vi(n)),bin=(k,b)=>cat(vi(k*8+2),vi(b.length),b),str=(k,s)=>bin(k,Buffer.from(s));
function frame(b,flag=0,opts){const bytes=flag===1?zlib.gzipSync(b,opts):b;const h=Buffer.alloc(5);h[0]=flag;h.writeUInt32BE(bytes.length,1);return cat(h,bytes);}
const good=cat(num(1,1),str(2,'normal'),str(75,'keep')),ad=cat(num(1,5),str(7,'paid'));
const intro=items=>cat(num(1,28),bin(22,cat(items.map(x=>bin(1,x)),str(2,'pagination'))));
const ai=(cm,items)=>cat(cm?bin(1,str(2,'cm')):Buffer.alloc(0),bin(2,bin(1,intro(items))),num(88,7));
const trailer=frame(Buffer.from('grpc-status: 0\r\n'),128);
function env(){
 const db=new Map(),prefs={valueForKey:k=>db.get(k),setValueForKey:(v,k)=>{db.set(k,v);return true;}};
 function run(name,req,res){
   const calls=[],ctx={$request:req,$done:v=>calls.push(v),$prefs:prefs};
   if(res)ctx.$response=res;
   scripts[name].runInNewContext(ctx,{timeout:1500});assert.equal(calls.length,1);return calls[0];
 }
 const req=(action,config)=>({url:base+'local',method:'POST',body:JSON.stringify({action,config}),headers:{'content-type':'application/json','X-Bili-Assistant':'1.2',Origin:app}});
 const api=(action='load',config)=>JSON.parse(run('Panel',req(action,config)).body);
 const set=v=>assert.equal(api('save',{...api().options,...v}).ok,true);
 const ui=(p,body,host=app)=>{const out=run('UI',{url:host+p},{statusCode:200,body:JSON.stringify(body),headers:{'Content-Type':'application/json; charset=utf-8'}});return out.body?JSON.parse(out.body):body;};
 const video=(name,b,status='0',type='application/grpc',root=view)=>{
   const u=root+name;const out=run('Video',{url:u,headers:{}},{statusCode:200,headers:{'content-type':type,'grpc-status':status},bodyBytes:Uint8Array.from(b).buffer});
   return out.bodyBytes?Buffer.from(out.bodyBytes):null;
 };
 return {db,prefs,run,api,req,set,ui,video};
}
test('QX paths are unique, with old fixed rules and no comment/play stream handling',()=>{
 assert.equal(rules.filter(x=>x[1]==='reject-dict').length,5);
 for(const url of [base,base+'?from=ios',base+'local',app+'/x/v2/account/mine?x=1',app+'/x/v2/account/mine/ipad',app+'/x/v2/feed/index/story/cart',app+'/x/resource/show/tab/v2',app+'/x/v2/view/relates','https://api.live.bilibili.com/xlive/app-room/v1/index/getInfoByRoom',...['View','ViewProgress','PlayPause','AIRelateAsync','RelatesFeed'].map(x=>view+x)])assert.equal(match(url).length,1,url);
 for(const url of [app+'/bilibili.main.community.reply.v1.Reply/MainList',app+'/bilibili.main.community.reply.v1.Reply/DetailList',app+'/bilibili.main.community.reply.v2.Reply/SubjectDescription',app+'/x/v2/reply/main',app+'/bilibili.app.playerunite.v1.Player/PlayViewUnite',app+'/bilibili.community.service.dm.v1.DM/DmView',base+'localx',view+'PlayPauseMore',view.replace('app.bilibili.com','grpc.biliapi.net')+'View'])assert.equal(match(url).length,0,url);
 assert.ok(!snippet.match(/^hostname.*/m)[0].includes('grpc.biliapi.net'));
 assert.ok(!/belcheck|github\.com\/Biliverse/i.test(snippet));
});
test('Bili webview page, defaults, guarded POST, read-back, invalid config and errors',()=>{
 const {run,req,api,set,prefs}=env();
 const r=run('Panel',{url:base+'?test=1',method:'GET'});
 assert.match(r.body,/B站助手/);assert.match(r.headers['Content-Type'],/text\/html/);
 const inline=r.body.match(/<script>([\s\S]+?)<\/script>/)[1];new vm.Script(inline);
 const conf=api().defaults;for(const key of Object.keys(conf))assert.ok(inline.includes("['"+key+"',"),key);
 set({feed:false});assert.equal(api().options.feed,false);
 assert.equal(api('save',{bogus:true}).ok,false);assert.equal(api('save',{...conf,feed:'false'}).ok,false);
 const cross=req('save',conf);cross.headers.Origin='https://other.invalid';
 assert.match(run('Panel',cross).status,/400/);assert.equal(api().options.feed,false);
 const missing=req('save',conf);delete missing.headers['X-Bili-Assistant'];assert.match(run('Panel',missing).status,/400/);
 prefs.setValueForKey=()=>false;assert.equal(api('save',conf).ok,false);
});
test('iPhone and iPad entry, no duplicates, known IDs and unknown fields preserved',()=>{
 const {ui,api,set}=env(),p='/x/v2/account/mine',setting={id:4022,title:'设置',uri:'bilibili://user_center/setting'},asset={id:4001,title:'我的收藏'};
 const orig={code:0,data:{vip:{type:0},vip_section:{t:1},sections_v2:[{items:[asset,{id:1234}]},{title:'更多服务',items:[setting]},{title:'other',items:[{id:8001}]}]}};
 const a=ui(p,orig);assert.equal(a.data.sections_v2[1].items[1].title,'B站助手');
 assert.equal(decodeURIComponent(a.data.sections_v2[1].items[1].uri.split('url=')[1]),base);assert.deepEqual(a.data.sections_v2[0].items,[asset]);assert.deepEqual(a.data.sections_v2[2],orig.data.sections_v2[2]);
 assert.deepEqual(ui(p,a),a);assert.deepEqual(a.data.vip,orig.data.vip);assert.ok(!a.data.vip_section);
 set({profile:false,vipPromo:false,fav:false});const result=ui(p,orig,'https://app.biliapi.net');
 assert.equal(result.data.sections_v2[0].items[0].id,1234);assert.deepEqual(result.data.vip_section,{t:1});
 assert.equal(ui(p+'/ipad',{code:0,data:{ipad_more_sections:[]}}).data.ipad_more_sections[0].title,'B站助手');
 assert.equal(api().hits.Mine.n,4);
});
test('settings control navigation, feed, live and JSON video fallback without touching account info',()=>{
 const {ui,set}=env();const orig={code:0,data:{tab:[39,40,41,3502,3503,9999].map(id=>({id,pos:4})),top:[{id:3510},{id:765}],bottom:[{id:177},{id:179},{id:181},{id:600}]}};
 const nav='/x/resource/show/tab/v2';
 assert.deepEqual(ui(nav,orig).data.tab.map(x=>x.id),[39,40,3502,41,3503]);
 set({hotTab:false,liveTab:false,bangumiTab:false,filmTab:false,dynamic:false});
 const n=ui(nav,orig);assert.deepEqual(n.data.tab,[{id:40,pos:1}]);assert.deepEqual(n.data.bottom.map(x=>x.id),[177,181]);
 set({navigation:false,top:false,bottom:false});assert.deepEqual(ui(nav,orig),orig);
 const feed={code:0,data:{items:[{card_goto:'ad_video'},{card_goto:'av'}]}};
 assert.equal(ui('/x/v2/feed/index/story/cart',feed).data.items.length,1);
 set({story:false});assert.deepEqual(ui('/x/v2/feed/index/story/cart',feed),feed);
 const room={code:0,data:{activity_banner_info:{x:1},shopping_info:{is_show:1}}};
 const roompath='/xlive/app-room/v1/index/getInfoByRoom',live='https://api.live.bilibili.com';
 assert.equal(ui(roompath,room,live).data.shopping_info.is_show,0);set({liveRoom:false});assert.deepEqual(ui(roompath,room,live),room);
 const page={code:0,data:{relates:[{goto:'cm'},{goto:'av'}],cm_under_player:{},title:'ok'}};
 assert.deepEqual(ui('/x/v2/view',page),{code:0,data:{relates:[{goto:'av'}],title:'ok'}});assert.deepEqual(ui('/x/v2/account/myinfo',page),page);
});
test('gzip and regular frames: removes CM and paid card, preserving pagination, trailer and normal records',()=>{
 const {video,set,api}=env();
 const input=ai(true,[good,ad]),target=ai(false,[good]);
 for(const [flag,level] of [[0,0],[1,0],[1,1],[1,9]]){
   const out=video('AIRelateAsync',cat(frame(input,flag,{level}),trailer));
   assert.deepEqual(out,cat(frame(target),trailer));
 }
 const many=Array.from({length:350},(_,i)=>cat(good,num(80,i)));
 assert.deepEqual(video('AIRelateAsync',frame(ai(true,[ad,...many]),1)),frame(ai(false,many)));
 assert.equal(api().hits.AIRelateAsync.n,5);
 set({stripCM:false,related:false});assert.equal(video('AIRelateAsync',frame(input)),null);
 set({strictAsync:true});assert.deepEqual(video('AIRelateAsync',frame(input)),Buffer.alloc(5));
});
test('initial view only edits introduction and cm, leaving comment tab bytes unchanged',()=>{
 const {video}=env(),reply=cat(num(1,2),bin(3,str(1,'reply'))),mk=items=>cat(bin(5,cat(bin(1,cat(num(1,1),bin(2,bin(2,intro(items))))),bin(1,reply))),num(13,22));
 assert.deepEqual(video('View',frame(cat(bin(7,str(1,'ad')),mk([ad,good])))),frame(mk([good])));
 assert.deepEqual(video('RelatesFeed',frame(cat(bin(1,ad),bin(1,good),num(22,2)))),frame(cat(bin(1,good),num(22,2))));
 assert.deepEqual(video('ViewProgress',frame(bin(1,cat(bin(1,str(1,'guide')),num(4,4))))),frame(bin(1,num(4,4))));
 assert.deepEqual(video('View',frame(cat(bin(48,ad),bin(10,str(7,'cm')),num(2,6))),'0','application/grpc',app+'/bilibili.app.view.v1.View/'),frame(num(2,6)));
});
test('pause echo returns a five-byte success; hit records contain no request or account data',()=>{
 const {run,api,set,db}=env(),pause=()=>run('Video',{url:view+'PlayPause?secret=123',headers:{cookie:'secret=123'}});
 const resp=pause();assert.deepEqual(Buffer.from(resp.bodyBytes),Buffer.alloc(5));assert.equal(resp.headers['grpc-status'],'0');assert.match(resp.status,/200/);
 assert.equal(api().hits.PlayPause.n,1);assert.ok(!JSON.stringify([...db]).includes('secret'));set({diagnostics:false});pause();assert.equal(api().hits.PlayPause.n,1);
 assert.equal(api('clear').hits.PlayPause,null);assert.equal(api().options.diagnostics,false);
});
test('malformed gzip, bad grpc-status, multi-frame, non-JSON and unrelated traffic pass through',()=>{
 const {run,video}=env();const b=frame(ai(true,[ad]),1);
 assert.equal(video('AIRelateAsync',b,'2'),null);
 assert.equal(video('AIRelateAsync',cat(b,b)),null);
 b[b.length-8]^=1;assert.equal(video('AIRelateAsync',b),null);
 assert.equal(video('AIRelateAsync',Buffer.of(1,0,0,0,100)),null);
 assert.equal(video('AIRelateAsync',frame(Buffer.of(143,143))),null);
 assert.equal(video('AIRelateAsync',frame(ai(true,[ad])),'0','text/html'),null);
 assert.equal(Object.keys(run('UI',{url:app+'/x/v2/account/mine'},{statusCode:200,headers:{},body:'invalid json'})).length,0);
});

test('panel interaction handlers: 31 options, dependent toggles, saving, reset and clearing local records',async()=>{
 const {run,api}=env(),page=run('Panel',{url:base}).body;
 const registry={};
 function element(tag='div'){
   const el={children:[],tag,appendChild(c){this.children.push(c);c.parentNode=this;},classList:{add(){},toggle(){}},style:{},insertAdjacentHTML(){},scrollIntoView(){}};
   Object.defineProperties(el,{
    innerHTML:{set(markup){this.children=[];this.appendChild(element('span'));const child=element(tag==='label'?'input':'div');this.appendChild(child);const m=markup.match(/id="(\w+)"/);if(m)registry[m[1]]=child;}},
    lastElementChild:{get(){return this.children.at(-1)}}
   });
   return el;
 }
 for(const m of page.matchAll(/<(?:div|details|fieldset|button|small|p) id="(\w+)"/g))registry[m[1]]=element();
 const ctx={document:{getElementById:id=>registry[id],createElement:element},confirm:()=>true,setTimeout,clearTimeout,AbortController,
  fetch:async(url,init)=>{
    const result=run('Panel',{url:app+url,method:init.method,headers:init.headers,body:init.body});
    return {ok:result.status.includes('200'),json:async()=>JSON.parse(result.body)};
  }};
 vm.runInNewContext(page.match(/<script>([\s\S]+?)<\/script>/)[1],ctx);
 await new Promise(r=>setImmediate(r));
 assert.equal(registry.groups.disabled,false);assert.equal(registry.groups.children.length,6);
 assert.equal(Object.keys(api().defaults).length,31);
 registry.navigation.checked=false;registry.navigation.onchange();assert.ok(registry.liveTab.disabled);
 assert.equal(registry.save.disabled,false);await registry.save.onclick();
 assert.equal(api().options.navigation,false);assert.match(registry.status.textContent,/已保存/);
 registry.reset.onclick();await registry.save.onclick();assert.equal(api().options.navigation,true);
 run('Video',{url:view+'PlayPause'});registry.jump.onclick();await new Promise(r=>setImmediate(r));
 assert.equal(registry.diag.open,true);assert.match(registry.brief.textContent,/暂停 1 次/);
 registry.clear.onclick();await new Promise(r=>setImmediate(r));assert.equal(api().hits.PlayPause,null);
});
