// B站助手 1.2.0 · Quantumult X · 2026-12-29
// Preference keys are local to QX. No page analytics or outbound requests.
(function () {
  'use strict';
  const KEY = 'bili.assistant.v12.';
  const BASE = 'https://app.bilibili.com/qx-bili-assistant/';
  const defaults = {
    splash:true, feed:true, story:true, topActivity:true, searchSquare:true,
    navigation:true, top:true, bottom:true, liveTab:true, bangumiTab:true, hotTab:true, filmTab:true, dynamic:true,
    profile:true, vipPromo:true, creator:true, profileTips:true, history:true, offline:true, fav:true, later:true,
    pgcRelated:true, pgcPage:true, shopping:true, liveRoom:true, liveFeed:true,
    stripCM:true, related:true, guide:true, strictAsync:false, diagnostics:true
  };
  const metrics = ['Mine','View','AIRelateAsync','RelatesFeed','PlayPause','ViewProgress','Legacy','JSONView'];
  function read(k) {
    try {return JSON.parse($prefs.valueForKey(KEY+k) || 'null');} catch (_) {return null;}
  }
  function write(k,v) {
    try {return $prefs.setValueForKey(JSON.stringify(v),KEY+k) === true;} catch (_) {return false;}
  }
  function options(v) {
    const d = Object.assign({},defaults);
    for (const k of Object.keys(d)) if (v && typeof v[k] === 'boolean') d[k]=v[k];
    return d;
  }
  const opt = options(read('options'));
  function record(name,result,host) {
    if (!opt.diagnostics || metrics.indexOf(name)<0) return;
    const prev=read('hit.'+name)||{};
    write('hit.'+name,{n:(Number(prev.n)||0)+1,t:Date.now(),result,host});
  }
  function header(h,n) {
    const key=Object.keys(h||{}).find(k=>k.toLowerCase()===n);
    return key ? String(h[key]) : '';
  }
  const path=$request.url.split(/[?#]/)[0];
  const method=String($request.method||'GET').toUpperCase();
  const headers={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
  function reply(status,type,body){
    return $done({status:'HTTP/1.1 '+status,headers:Object.assign({},headers,{'Content-Type':type+'; charset=utf-8'}),body});
  }
  const fail=()=>reply('400 Bad Request','application/json','{"ok":false}');
  if((path===BASE||path===BASE.slice(0,-1))&&method==='GET')return reply('200 OK','text/html',page());
  const h=$request.headers||{};
  const origin=header(h,'origin');
  if(path!==BASE+'local'||method!=='POST'||header(h,'x-bili-assistant')!=='1.2'||
    (origin&&origin!=='https://app.bilibili.com')||
    header(h,'content-type').split(';')[0].trim().toLowerCase()!=='application/json')return fail();
  try {
    let data=$request.body;
    if(typeof data!=='string'&&$request.bodyBytes&&$request.bodyBytes.byteLength<=4096)
      data=String.fromCharCode.apply(null,new Uint8Array($request.bodyBytes));
    if(typeof data!=='string'||data.length>4096)return fail();
    const {action,config}=JSON.parse(data);
    if(action==='save'){
      if(!config||Array.isArray(config)||Object.keys(config).length!==Object.keys(defaults).length||
        Object.keys(defaults).some(k=>typeof config[k]!=='boolean'))return fail();
      const v=options(config);
      if(!write('options',v)||JSON.stringify(options(read('options')))!==JSON.stringify(v))return fail();
    } else if(action==='clear'){
      for(const key of metrics)if(!write('hit.'+key,null))return fail();
    } else if(action!=='load'&&action!=='refresh')return fail();
    const hits={};
    for(const k of metrics)hits[k]=read('hit.'+k);
    return reply('200 OK','application/json',JSON.stringify({ok:true,version:'1.2',defaults,options:options(read('options')),hits}));
  }catch(_){return fail();}
  function page(){return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light dark"><title>B站助手</title>
<style>
:root{--bg:#f3f4f8;--card:white;--ink:#1e2430;--muted:#697284;--line:#e6e9ef;--tint:#ffedf3;--pink:#d7316a;--off:#c9ced8;--on:#f45b8a;--ok:#137656;--mint:#e2f5ea;--warn:#ac5b07;--shadow:0 2px 5px #22314604}
@media(prefers-color-scheme:dark){:root{--bg:#111318;--card:#1f222b;--ink:#f6f6f9;--muted:#a8afc0;--line:#343743;--tint:#422638;--pink:#ff8cb0;--off:#535869;--on:#f45b8a;--ok:#70d7b2;--mint:#15372e;--warn:#ffb96c;--shadow:none}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;-webkit-tap-highlight-color:transparent}main,.bar{width:min(100%,590px);margin:auto;padding:0 16px}main{padding-top:18px;padding-bottom:calc(165px + env(safe-area-inset-bottom))}
header{display:flex;align-items:center;gap:12px;margin:4px 2px 22px}.mark{background:#f45b8a;color:white;display:grid;place-items:center;width:48px;height:48px;border-radius:16px}
h1{font-size:24px;line-height:1.3;margin:0;letter-spacing:.3px}small,p,.hint{font-size:13px;color:var(--muted);margin:0}
button{font:inherit;font-weight:600;border:0;background:transparent;color:var(--pink);min-height:44px;cursor:pointer;padding:0 6px}button:disabled{opacity:.55;cursor:default}
header button{margin-left:auto;font-size:14px}svg{stroke:currentColor;fill:none;stroke-linejoin:round;stroke-linecap:round;stroke-width:1.8;width:22px;height:22px}
details{background:var(--card);border-radius:18px;margin:10px 0;box-shadow:var(--shadow);overflow:hidden}summary{display:flex;align-items:center;gap:13px;padding:16px;cursor:pointer;list-style:none;min-height:76px}
summary::-webkit-details-marker{display:none}summary b{font-size:17px;font-weight:600}summary small{display:block;margin-top:1px}summary:after{content:"";width:7px;height:7px;border:solid var(--muted);border-width:1.6px 1.6px 0 0;transform:rotate(45deg);margin:0 4px 0 auto}details[open] summary:after{transform:rotate(135deg)}
.sym{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:13px;background:var(--tint);color:var(--pink)}
label,.readout{display:flex;gap:16px;justify-content:space-between;align-items:center;padding:13px 0;min-height:54px;border-top:1px solid var(--line)}label{cursor:pointer}
fieldset{padding:0;margin:0;min-inline-size:0;border:0}fieldset:disabled{opacity:.65}.rows{padding:0 16px 4px}.rows small{display:block;margin-top:3px}.dim{opacity:.48;cursor:default}
input{appearance:none;-webkit-appearance:none;width:45px;height:27px;margin:0;flex:none;border-radius:22px;background:var(--off);transition:.15s}input:before{content:"";display:block;background:white;width:21px;height:21px;margin:3px;border-radius:50%;box-shadow:0 1px 4px #0002;transition:.15s}input:checked{background:var(--on)}input:checked:before{transform:translateX(18px)}
.note{margin:0;padding:12px 0 14px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}.warn{color:var(--warn)}.okay{color:var(--ok)}.meta{display:inline-block;padding:4px 9px;border-radius:10px;color:var(--ok);background:var(--mint);font-size:12px;font-weight:500}
.readout{gap:6px}.readout b{font-weight:500}.right{text-align:right;overflow-wrap:anywhere}.right small{font-size:11px}.tools{display:flex;justify-content:space-between;border-top:1px solid var(--line)}.tools button{font-size:14px}
footer{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:10px 0 calc(env(safe-area-inset-bottom) + 12px)}.actions{display:flex;gap:10px;margin-top:8px}.actions button{border-radius:14px;background:var(--bg);color:var(--ink);padding:0 20px;height:46px}.actions #save{color:white;background:#df376f;flex:1}#status{font-size:13px;min-height:20px}.hint{padding:7px 4px}#load{display:none}#load.show{display:block;margin:auto}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head>
<body><main>
<header><span class="mark"><svg viewBox="0 0 24 24" style="width:31px;height:31px"><path d="M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM6 2l4 4m8-4-4 4M7 11v4m5-2v2m5-5v5"/></svg></span>
<div><h1>B站助手</h1><small>1.2.0 · 设置仅存于本机</small></div><button id="jump">查看命中</button></header>
<button id="load">重新读取设置</button><fieldset id="groups" disabled></fieldset>
<details id="diag"><summary><span class="sym"><svg viewBox="0 0 24 24"><path d="M2 12h5l3-9 4 18 3-9h5"/></svg></span><span><b>命中记录</b><small id="brief">检查视频广告是否经过重写</small></span></summary>
<div class="rows"><div id="hits"></div><p id="advice" class="note"></p><div class="tools"><button id="refresh">刷新记录</button><button id="clear">清空记录</button></div></div></details>
<p class="hint">保存后返回 B 站刷新。导航和开屏设置可能需要退出后台后重新打开。</p>
</main><footer><div class="bar"><div id="status" role="status" aria-live="polite">正在读取本机设置…</div><div class="actions"><button id="reset" disabled>恢复默认</button><button id="save" disabled>保存修改</button></div></div></footer>
<script>
'use strict';
const $=id=>document.getElementById(id);
const groups=[
 ['首页与搜索','开屏、推荐流、竖屏与热搜','M3 10 12 3l9 7v10H15v-6H9v6H3Z',[
  ['splash','清理开屏广告'],['feed','过滤首页广告和横幅'],['story','过滤竖屏推荐广告'],['topActivity','隐藏顶部活动图标'],['searchSquare','搜索页只保留历史记录']]],
 ['导航栏','顶部频道、消息入口与底栏','M3 5h18M3 12h18M3 19h18M6 3v4m10 3v4M9 17v4',[
  ['navigation','精简首页频道','始终保留推荐。关闭后使用原有频道。'],['liveTab','显示直播','','navigation'],['bangumiTab','显示番剧','','navigation'],['hotTab','显示热门','','navigation'],['filmTab','显示影视','','navigation'],['top','顶部只保留消息入口'],['bottom','精简底部导航','保留首页和我的，动态可单独选择。'],['dynamic','显示动态','','bottom']]],
 ['视频播放','视频下方、相关推荐与暂停弹窗','M3 5h18v14H3zM10 9l5 3-5 3Z',[
  ['stripCM','隐藏播放器下方广告条'],['related','过滤相关推荐推广卡','含广告、游戏推广与课程卡。'],['guide','清理播放过程引导','部分普通引导也可能消失。'],['strictAsync','清空异步推荐内容','仅在异步推荐已命中、仍有广告时尝试。会同时丢失该响应内的正常推荐和分页。']]],
 ['我的','常用功能、会员推广与创作中心','M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2',[
  ['profile','精简个人中心菜单','保留常用入口、设置和 B 站助手。'],['vipPromo','隐藏会员推广卡'],['profileTips','隐藏直播及答题提示'],['creator','显示创作中心'],['offline','显示离线缓存'],['history','显示历史记录'],['fav','显示我的收藏'],['later','显示稍后再看']]],
 ['番剧与直播','影视页面、直播间与购物推荐','M3 7h18v13H3zM7 3l4 4m6-4-4 4M8 12v3m4-5v7m4-5v3',[
  ['pgcRelated','过滤番剧关联推广'],['pgcPage','精简番剧和影视页面'],['liveRoom','隐藏直播间活动与购物入口'],['shopping','清理直播商品卡'],['liveFeed','隐藏直播推荐横幅']]],
 ['通用','本机记录与固定规则','M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6 8.4 8.4m7.2 7.2 2.8 2.8M5.6 18.4l2.8-2.8m7.2-7.2 2.8-2.8M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',[
  ['diagnostics','记录接口命中','只记次数、最近时间、主机和处理结果。关闭后停止新增，可手动清空。']]]
];
const labels={Mine:'我的入口',View:'视频详情',AIRelateAsync:'异步推荐',RelatesFeed:'更多推荐',PlayPause:'暂停广告',ViewProgress:'播放引导',Legacy:'旧版接口',JSONView:'旧版详情'};
let initial,defaults,busy=false;
const controls={},deps={};
function build(){
 for(const [name,desc,path,rows] of groups){
  const box=document.createElement('details');
  box.innerHTML='<summary><span class="sym"><svg viewBox="0 0 24 24"><path d="'+path+'"/></svg></span><span><b>'+name+'</b><small>'+desc+'</small></span></summary><div class="rows"></div>';
  const wrap=box.lastElementChild;
  for(const [id,title,note,parent] of rows){
   const row=document.createElement('label');
   row.innerHTML='<span>'+title+(note?'<small>'+note+'</small>':'')+'</span><input type="checkbox" role="switch" id="'+id+'">';
   controls[id]=row.lastElementChild;
   if(parent)deps[id]=parent;
   controls[id].onchange=()=>{
    if(id==='strictAsync'&&controls[id].checked&&!confirm('这会移除整个异步推荐响应，包括正常视频卡片。确定继续？'))controls[id].checked=false;
    sync();showStatus(dirty()?'有修改待保存':'设置未变化');
   };
   wrap.appendChild(row);
  }
  if(name==='视频播放')wrap.insertAdjacentHTML('beforeend','<p class="note">暂停广告固定拦截。暂停视频后，可在命中记录里检查 PlayPause。</p>');
  if(name==='通用')wrap.insertAdjacentHTML('beforeend','<p class="note">保留原版固定拦截，包括默认搜索词、番剧推广卡、活动素材、会员广告上报与漫画活动。可在 QX 停用本资源以关闭全部功能。</p>');
  $('groups').appendChild(box);
 }
}
function showStatus(text,warn=false){$('status').textContent=text;$('status').className=warn?'warn':'';}
function values(){const data={};for(const k in controls)data[k]=controls[k].checked;return data;}
function dirty(){return initial&&Object.keys(controls).some(k=>controls[k].checked!==initial[k]);}
function sync(){
 $('groups').disabled=busy||!initial;$('reset').disabled=busy||!initial;$('save').disabled=busy||!dirty();
 for(const k in deps){const off=!controls[deps[k]].checked;controls[k].disabled=off;controls[k].parentNode.classList.toggle('dim',off);}
}
function fill(data){for(const k in controls)controls[k].checked=!!data[k];sync();}
async function api(action,config){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
 try {
  const r=await fetch('/qx-bili-assistant/local',{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json','X-Bili-Assistant':'1.2'},body:JSON.stringify({action,config})});
  if(!r.ok)throw Error();
  const d=await r.json();if(!d.ok||d.version!=='1.2'||!d.options||!d.defaults||!d.hits)throw Error();
  return d;
 }finally{clearTimeout(timer);}
}
function hits(d){
 const h=d.hits;$('hits').textContent='';
 for(const key of Object.keys(labels)){
  const row=document.createElement('div');row.className='readout';
  const item=h[key];row.innerHTML='<div><b>'+labels[key]+'</b><small>'+key+'</small></div><div class="right"></div>';
  const right=row.lastElementChild;
  if(item){
   const date=new Date(item.t);
   right.textContent=item.result+' · '+item.n+' 次';
   right.classList.add(item.result.startsWith('已')?'okay':'warn');
   const t=document.createElement('small');t.textContent=item.host+' · '+(date.getMonth()+1)+'/'+date.getDate()+' '+date.toTimeString().slice(0,8);right.appendChild(t);
  } else {right.textContent='未命中';right.style.color='var(--muted)';}
  $('hits').appendChild(row);
 }
 $('brief').textContent=d.options.diagnostics?'异步推荐 '+(h.AIRelateAsync?.n||0)+' 次 · 暂停 '+(h.PlayPause?.n||0)+' 次':'记录已暂停';
 $('advice').textContent=!d.options.diagnostics?'当前显示之前的记录。':!h.AIRelateAsync&&!h.PlayPause?'先打开新视频并暂停至少 5 秒，再刷新记录。若两项始终未命中，可试用配套回退分流。':'次数表示规则收到请求或响应。若仍有广告，请记录对应接口的结果和时间。';
}
async function run(action){
 if(busy)return;busy=true;sync();
 try{
  const d=await api(action,action==='save'?values():undefined);
  if(action==='save'&&Object.keys(controls).some(k=>d.options[k]!==controls[k].checked))throw Error();
  if(!initial||action==='load'||action==='save'){initial=d.options;defaults=d.defaults;fill(initial);}
  hits(d);$('load').className='';
  showStatus(action==='save'?'已保存，返回 B 站刷新页面':action==='clear'?'记录已清空':dirty()?'有修改待保存':'本机设置已读取');
 }catch(_){showStatus(action==='save'?'保存失败，请检查 QX 重写后重试':'读取失败，请检查 QX 重写和 MITM',true);if(!initial)$('load').className='show';}
 finally{busy=false;sync();}
}
$('jump').onclick=()=>{$('diag').open=true;$('diag').scrollIntoView({block:'start'});run('refresh');};
$('reset').onclick=()=>{fill(defaults);showStatus(dirty()?'已恢复默认，点保存后生效':'已是默认设置');};
$('save').onclick=()=>run('save');$('load').onclick=()=>run('load');$('refresh').onclick=()=>run('refresh');
$('clear').onclick=()=>{if(confirm('清空本机命中记录？已保存的设置会保留。'))run('clear');};
build();run('load');
</script></body></html>`;}
})();
