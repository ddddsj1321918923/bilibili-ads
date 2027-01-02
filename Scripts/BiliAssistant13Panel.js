// B站助手 1.3.0 · Quantumult X · 2027-01-02
// Preference keys are local to QX. No page analytics or outbound requests.
(function () {
  'use strict';
  const KEY = 'bili.assistant.v13.';
  const BASE = 'https://app.bilibili.com/qx-bili-assistant/';
  const defaults = {
    splash:true, feed:true, story:true, topActivity:true, searchSquare:true,
    navigation:true, top:true, bottom:true, liveTab:true, bangumiTab:true, hotTab:true, filmTab:true, dynamic:true,
    profile:true, vipPromo:true, creator:true, profileTips:true, history:true, offline:true, fav:true, later:true,
    pgcRelated:true, pgcPage:true, shopping:true, liveRoom:true, liveFeed:true,
    stripCM:true, related:true, guide:true, strictAsync:false, diagnostics:true,
    minDuration:0,maxDuration:0,minViews:0,titleWords:'',upBlock:'',upAllow:'',zoneBlock:'',
    hideVertical:false,hideLive:false,hidePGC:false,hideArticles:false,hideSeen:false,
    allowFollowed:false,dedupe:false,alsoStory:false,alsoJSON:false,
    hideReason:false,noInlineDM:false,noAutoPlay:false,quietBadges:false,
    gameCard:true,courseCard:true,hideRelated:false,
    feedSort:'original',channelOrder:'live,promo,bangumi,hot,film',quickOrder:'server',
    entryPosition:'after',panelTheme:'auto',accent:'pink'
  };
  const metrics = ['Feed','Story','Navigation','Mine','View','AIRelateAsync','RelatesFeed','PlayPause','ViewProgress','Legacy','JSONView'];
  function read(k) {
    try {return JSON.parse($prefs.valueForKey(KEY+k) || 'null');} catch (_) {return null;}
  }
  function write(k,v) {
    try {return $prefs.setValueForKey(JSON.stringify(v),KEY+k) === true;} catch (_) {return false;}
  }
  const choices={
    feedSort:['original','views','long','short'],entryPosition:['after','first','last'],
    panelTheme:['auto','light','dark'],accent:['pink','blue','jade','violet']
  };
  const orders={channelOrder:['live','promo','bangumi','hot','film'],quickOrder:['offline','history','fav','later']};
  const maxValues={minViews:10000000000,minDuration:86400,maxDuration:86400};
  function allowed(k,v){
    if(typeof defaults[k]==='boolean')return typeof v==='boolean';
    if(typeof defaults[k]==='number')return Number.isSafeInteger(v)&&v>=0&&v<=maxValues[k];
    if(typeof v!=='string')return false;
    if(choices[k])return choices[k].includes(v);
    if(orders[k]){
      if(k==='quickOrder'&&v==='server')return true;
      const a=v.split(',');
      return a.length===orders[k].length&&orders[k].every(id=>a.includes(id));
    }
    return v.length<=1200&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
  }
  function options(v) {
    const d=Object.assign({},defaults);
    if(v&&typeof v==='object')for(const k of Object.keys(d))if(allowed(k,v[k]))d[k]=v[k];
    if(d.maxDuration>0&&d.maxDuration<d.minDuration)d.maxDuration=0;
    return d;
  }
  function loadOptions(){
    const value=read('options');
    if(value)return options(value);
    // Import v1.2 booleans only. No v1.2 configuration or counters are overwritten.
    let old={};
    try{old=JSON.parse($prefs.valueForKey('bili.assistant.v12.options')||'{}')||{};}catch(_){}
    const migrated={};
    for(const k of Object.keys(defaults))if(typeof defaults[k]==='boolean'&&typeof old[k]==='boolean')migrated[k]=old[k];
    return options(migrated);
  }
  const opt=loadOptions();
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
  if(path!==BASE+'local'||method!=='POST'||header(h,'x-bili-assistant')!=='1.3'||
    (origin&&origin!=='https://app.bilibili.com')||
    header(h,'content-type').split(';')[0].trim().toLowerCase()!=='application/json')return fail();
  try {
    let data=$request.body;
    if(typeof data!=='string'&&$request.bodyBytes&&$request.bodyBytes.byteLength<=65536)
      data=String.fromCharCode.apply(null,new Uint8Array($request.bodyBytes));
    if(typeof data!=='string'||data.length>65536)return fail();
    const {action,config}=JSON.parse(data);
    if(action==='save'){
      if(!config||Array.isArray(config)||Object.keys(config).length!==Object.keys(defaults).length||
        Object.keys(defaults).some(k=>!allowed(k,config[k]))||(config.maxDuration>0&&config.minDuration>config.maxDuration))return fail();
      const v=options(config);
      if(!write('options',v)||JSON.stringify(options(read('options')))!==JSON.stringify(v))return fail();
    } else if(action==='clear'){
      for(const key of metrics)if(!write('hit.'+key,null))return fail();
    } else if(action!=='load'&&action!=='refresh')return fail();
    const hits={};
    for(const k of metrics)hits[k]=read('hit.'+k);
    return reply('200 OK','application/json',JSON.stringify({ok:true,version:'1.3',defaults,options:loadOptions(),hits}));
  }catch(_){return fail();}
  function page(){return String.raw`<!doctype html>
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
input[type=checkbox]{appearance:none;-webkit-appearance:none;width:45px;height:27px;margin:0;flex:none;border-radius:22px;background:var(--off);transition:.15s}input[type=checkbox]:before{content:"";display:block;background:white;width:21px;height:21px;margin:3px;border-radius:50%;box-shadow:0 1px 4px #0002;transition:.15s}input[type=checkbox]:checked{background:var(--on)}input[type=checkbox]:checked:before{transform:translateX(18px)}
.note{margin:0;padding:12px 0 14px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}.warn{color:var(--warn)}.okay{color:var(--ok)}.meta{display:inline-block;padding:4px 9px;border-radius:10px;color:var(--ok);background:var(--mint);font-size:12px;font-weight:500}
.readout{gap:6px}.readout b{font-weight:500}.right{text-align:right;overflow-wrap:anywhere}.right small{font-size:11px}.tools{display:flex;justify-content:space-between;border-top:1px solid var(--line)}.tools button{font-size:14px}
footer{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:10px 0 calc(env(safe-area-inset-bottom) + 12px)}.actions{display:flex;gap:10px;margin-top:8px}.actions button{border-radius:14px;background:var(--bg);color:var(--ink);padding:0 20px;height:46px}.actions #save{color:white;background:#df376f;flex:1}#status{font-size:13px;min-height:20px}.hint{padding:7px 4px}#load{display:none}#load.show{display:block;margin:auto}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}

:root[data-theme=light]{color-scheme:light;--bg:#f3f4f8;--card:white;--ink:#1e2430;--muted:#697284;--line:#e6e9ef;--tint:#ffedf3;--pink:#d7316a;--off:#c9ced8;--on:#f45b8a;--ok:#137656;--mint:#e2f5ea;--warn:#ac5b07;--shadow:0 2px 5px #22314604}
:root[data-theme=dark]{color-scheme:dark;--bg:#111318;--card:#1f222b;--ink:#f6f6f9;--muted:#a8afc0;--line:#343743;--tint:#422638;--pink:#ff8cb0;--off:#535869;--on:#f45b8a;--ok:#70d7b2;--mint:#15372e;--warn:#ffb96c;--shadow:none}
:root[data-accent=blue]{--pink:#2672d6;--on:#3381ee;--tint:#4896ff1f}
:root[data-accent=jade]{--pink:#118269;--on:#13846b;--tint:#1aab881f}
:root[data-accent=violet]{--pink:#8458d8;--on:#8859db;--tint:#9368fe1c}
.mark{background:var(--on)}.actions #save{background:var(--on);color:#fff}.actions #save:disabled{color:var(--muted);background:var(--bg);opacity:1}
header{margin-bottom:16px}.field,select,textarea,input:not([type=checkbox]){font:inherit;font-size:16px;line-height:1.4;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:12px;min-width:0;max-width:100%;padding:10px 12px}
textarea{display:block;width:100%;resize:vertical;margin-top:8px}input[type=number]{width:115px;text-align:right}select{max-width:52%}
input:focus-visible,button:focus-visible,textarea:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--pink);outline-offset:1px}
textarea,input,select,summary{scroll-margin-bottom:170px}#find{width:100%;background:var(--card);padding:11px 15px;border-radius:14px}
.search{margin:0 0 12px}#missing{padding:16px;text-align:center}
#presets{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:10px 0 4px}
#presets button{padding:0 12px;min-height:38px;background:var(--tint);border-radius:11px;font-size:14px;flex:1}
.stack{display:block}.stack small{margin-top:4px}.sort{padding-top:14px;border-top:1px solid var(--line)}
.sortRow{display:flex;align-items:center;justify-content:space-between;min-height:44px}.sortRow span{flex:1}
.sortRow button{width:44px;height:42px;font-size:20px}.sortRow button:disabled{opacity:.25}
pre{white-space:pre-wrap;overflow-wrap:anywhere}
#tryout{margin-bottom:10px}#tryout input{width:100%;margin-top:7px}#tryout output{display:block;padding:12px;background:var(--tint);border-radius:12px;margin-top:10px;color:var(--ink)}
#sampleGrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}#sampleGrid input{text-align:left}
#backupText{font:13px/1.5 ui-monospace,monospace;min-height:110px}
[hidden]{display:none!important}.actions{gap:8px}.actions button{padding:0 13px}button:disabled{cursor:default}
summary small{overflow-wrap:anywhere}.right{max-width:63%}#presets button:active{background:var(--on);color:white}
</style></head>
<body><main>
<header><span class="mark"><svg viewBox="0 0 24 24" style="width:31px;height:31px"><path d="M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM6 2l4 4m8-4-4 4M7 11v4m5-2v2m5-5v5"/></svg></span>
<div><h1>B站助手</h1><small>1.3.0 · 设置仅存于本机</small></div><button id="jump">查看命中</button></header>
<button id="load">重新读取设置</button><div class="search"><input type="search" id="find" placeholder="搜索设置，如时长、竖屏、红点" aria-label="搜索设置"></div>
<fieldset id="groups" disabled><div id="presets"><button id="daily">日常推荐</button><button id="focus">专注模式</button><button id="longform">长视频</button></div>
<p id="missing" hidden>没有匹配的设置</p></fieldset>
<details id="diag"><summary><span class="sym"><svg viewBox="0 0 24 24"><path d="M2 12h5l3-9 4 18 3-9h5"/></svg></span><span><b>命中记录</b><small id="brief">检查视频广告是否经过重写</small></span></summary>
<div class="rows"><div id="hits"></div><p id="advice" class="note"></p><div class="tools"><button id="refresh">刷新记录</button><button id="clear">清空记录</button></div></div></details>
<p class="hint">保存后返回 B 站刷新。导航和开屏设置可能需要退出后台后重新打开。</p>
</main><footer><div class="bar"><div id="status" role="status" aria-live="polite">正在读取本机设置…</div><div class="actions"><button id="reset" disabled>恢复默认</button><button id="save" disabled>保存修改</button></div></div></footer>
<script>
'use strict';
const $=id=>document.getElementById(id);
const groups=[
 ['推荐筛选','关键词、UP 主、时长与播放量','M3 5h18l-7 8v6l-4 2v-8Z',[
  ['titleWords','屏蔽标题关键词','包含任意一项即隐藏，忽略大小写。','','text'],
  ['upBlock','屏蔽 UP 主','填写完整昵称或 UID。数字按 UID 处理。','','text'],
  ['upAllow','优先保留 UP 主','可覆盖名单和内容筛选，仍会处理广告和重复视频。','','text'],
  ['zoneBlock','屏蔽分区','填写分区全名或数字分区 ID。','','text'],
  ['minDuration','最短时长（秒）','0 表示不限。','','num'],
  ['maxDuration','最长时长（秒）','0 表示不限。','','num'],
  ['minViews','最低播放量','输入整数，缺少数据时保留。','','num'],
  ['allowFollowed','放行已关注的 UP 主','只对带有关注标记的卡片生效，手动屏蔽优先。'],
  ['alsoStory','同步到竖屏推荐'],['alsoJSON','同步到旧版视频相关推荐','只适用于 JSON 详情接口。']]],
 ['推荐卡片','排序、去重、卡片类型与预览','M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z',[
  ['feedSort','首页视频排序','仅重排同一批有数据的视频。','','select'],
  ['dedupe','同批视频去重'],['hideVertical','隐藏竖屏视频'],['hideLive','隐藏直播推荐'],['hidePGC','隐藏番剧、影视推荐'],['hideArticles','隐藏专栏推荐'],
  ['hideSeen','隐藏已观看视频','只识别卡片中明确的已观看标记。'],['hideReason','隐藏推荐理由'],['noAutoPlay','关闭首页卡片自动预览','仅当本次响应下发对应配置时生效。'],['noInlineDM','关闭首页预览弹幕']]],
 ['首页与搜索','开屏、推荐流、竖屏与热搜','M3 10 12 3l9 7v10H15v-6H9v6H3Z',[
  ['splash','清理开屏广告'],['feed','过滤首页广告和横幅'],['story','过滤竖屏推荐广告'],['topActivity','隐藏顶部活动图标'],['searchSquare','搜索页只保留历史记录']]],
 ['导航栏','顶部频道、消息入口与底栏','M3 5h18M3 12h18M3 19h18M6 3v4m10 3v4M9 17v4',[
  ['navigation','精简首页频道','始终保留推荐。关闭后使用原有频道。'],['channelOrder','调整频道顺序','用上下箭头排序，缺失或关闭的频道会跳过。','navigation','order'],['liveTab','显示直播','','navigation'],['bangumiTab','显示番剧','','navigation'],['hotTab','显示热门','','navigation'],['filmTab','显示影视','','navigation'],['top','顶部只保留消息入口'],['bottom','精简底部导航','保留首页和我的，动态可单独选择。'],['dynamic','显示动态','','bottom'],['quietBadges','隐藏导航和菜单红点','仅处理服务器下发的红点标志。']]],
 ['视频播放','视频下方、相关推荐与暂停弹窗','M3 5h18v14H3zM10 9l5 3-5 3Z',[
  ['stripCM','隐藏播放器下方广告条'],['hideRelated','隐藏全部相关推荐','移除已识别的推荐卡，保留详情与评论标签。'],['related','过滤相关推荐推广卡'],['gameCard','同时过滤游戏推广','','related'],['courseCard','同时过滤课程推广','','related'],['guide','清理播放过程引导','部分普通引导也可能消失。'],['strictAsync','清空异步推荐内容','仅在异步推荐已命中、仍有广告时尝试。会同时丢失该响应内的正常推荐和分页。']]],
 ['我的','常用功能、会员推广与创作中心','M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2',[
  ['entryPosition','助手入口位置','','','select'],['quickOrder','常用入口排序','仅在原分组内交换常用入口。','','order'],['profile','精简个人中心菜单','保留常用入口、设置和 B 站助手。'],['vipPromo','隐藏会员推广卡'],['profileTips','隐藏直播及答题提示'],['creator','显示创作中心'],['offline','显示离线缓存'],['history','显示历史记录'],['fav','显示我的收藏'],['later','显示稍后再看']]],
 ['番剧与直播','影视页面、直播间与购物推荐','M3 7h18v13H3zM7 3l4 4m6-4-4 4M8 12v3m4-5v7m4-5v3',[
  ['pgcRelated','过滤番剧关联推广'],['pgcPage','精简番剧和影视页面'],['liveRoom','隐藏直播间活动与购物入口'],['shopping','清理直播商品卡'],['liveFeed','隐藏直播推荐横幅']]],
 ['外观与备份','助手主题、配置导入与导出','M4 4h16v16H4zM8 4v6h8V4M8 16h8',[
  ['panelTheme','助手外观','只影响本设置页。','','select'],['accent','主题色','','','select']]],
 ['通用','本机记录与固定规则','M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6 8.4 8.4m7.2 7.2 2.8 2.8M5.6 18.4l2.8-2.8m7.2-7.2 2.8-2.8M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',[
  ['diagnostics','记录接口命中','只记次数、最近时间、主机和处理结果。关闭后停止新增，可手动清空。']]]
];
const labels={Feed:'首页推荐',Story:'竖屏推荐',Navigation:'导航栏',Mine:'我的入口',View:'视频详情',AIRelateAsync:'异步推荐',RelatesFeed:'更多推荐',PlayPause:'暂停广告',ViewProgress:'播放引导',Legacy:'旧版接口',JSONView:'旧版详情'};
  // Pure helpers also used by the settings page's private, in-memory example.
  function filtersFor(o){
    function fold(s){return typeof s==='string'||typeof s==='number'?String(s).trim().toLowerCase():'';}
    function tokens(s){return [...new Set(s.split(/[\n,，;；]+/).map(fold).filter(Boolean))];}
    const words=tokens(o.titleWords),ban=tokens(o.upBlock),allow=tokens(o.upAllow),zones=tokens(o.zoneBlock);
    function keyed(list,id,name){
      return list.some(k=>/^(?:uid[:：]?)?\d+$/.test(k)?id===k.replace(/^uid[:：]?/,''):k===name);
    }
    function seconds(v){
      if(typeof v==='number')return Number.isFinite(v)&&v>0?v:null;
      const s=fold(v);
      if(/^\d+$/.test(s))return Number(s)||null;
      if(!/^\d{1,4}:[0-5]\d(?::[0-5]\d)?$/.test(s))return null;
      return s.split(':').reduce((t,n)=>t*60+Number(n),0)||null;
    }
    function views(v){
      const m=fold(v).replace(/[,，\s]/g,'').match(/^(\d+(?:\.\d+)?)(万|萬|亿|億)?(?:次?播放)?$/);
      if(!m)return null;
      const n=Number(m[1])*(m[2]?(/[万萬]/.test(m[2])?1e4:1e8):1);
      return Number.isFinite(n)?n:null;
    }
    function yes(v){return v===true||v===1||v==='1';}
    const first=(...a)=>a.find(x=>x!==null&&x!==undefined&&x!=='');
    function info(x){
      const a=x.args||{},owner=x.owner||{},av=(x.mask&&x.mask.avatar)||x.avatar||{},p=x.player_args||{},dim=x.dimension||{};
      const kind=fold(x.card_goto||x.goto||p.type||x.card_type);
      const live=/^live(?:_|$)/.test(kind),pgc=/^(bangumi|pgc|ogv)(?:_|$)/.test(kind),article=/^(article|column)(?:_|$)/.test(kind);
      const aid=first(p.aid,a.aid,x.aid,kind==='av'&&x.param||undefined);
      const video=!live&&!pgc&&!article&&(/^(av|video|vertical_av|story)(?:_|$)/.test(kind)||!!(aid||x.bvid));
      const uri=typeof x.uri==='string'?x.uri:'';
      const param=k=>Number((uri.match(new RegExp('[?&]player_'+k+'=([0-9]+)(?:[&#]|$)'))||[])[1]);
      const w=Number(first(dim.width,p.width,param('width'))),h=Number(first(dim.height,p.height,param('height')));
      const uid=fold(first(a.up_id,owner.mid,av.up_id,x.mid,x.up_id)),name=fold(first(a.up_name,owner.name,av.text,x.author,x.up_name));
      const watched=yes(x.is_played)||yes(x.has_played)||yes(x.is_viewed)||yes(x.is_watched);
      const follow=[x.is_followed,a.is_followed,owner.is_followed,av.is_followed,x.is_follow].some(yes)||
        /^(已关注|已關注|已关注的UP主|你关注的UP主)$/.test(x.bottom_rcmd_reason||'');
      const duration=seconds(p.duration)||seconds(x.duration)||seconds(x.cover_right_text);
      const play=[(x.stat||{}).view,x.play,x.view,x.cover_left_text_1].map(views).find(v=>v!==null);
      const key=video?(aid&&String(aid)!=='0'?'a'+aid:x.bvid?'b'+x.bvid:''):'';
      return {live,pgc,article,video,key,uid,name,follow,watched,duration,play,vertical:kind==='vertical_av'||yes(x.is_vertical)||(w>0&&h>w),
        title:fold(x.title),zone:fold(first(a.rname,x.tname,x.rname)),rid:fold(first(a.rid,x.tid,x.rid))};
    }
    function reason(i){
      if(keyed(allow,i.uid,i.name))return '';
      if(keyed(ban,i.uid,i.name))return 'UP 主屏蔽名单';
      if(o.allowFollowed&&i.follow)return '';
      if(words.some(w=>i.title.includes(w)))return '标题关键词';
      if(zones.some(z=>z===i.zone||z===i.rid))return '分区';
      if(o.hideLive&&i.live)return '直播';
      if(o.hidePGC&&i.pgc)return '番剧影视';
      if(o.hideArticles&&i.article)return '专栏';
      if(!i.video)return '';
      if(o.hideVertical&&i.vertical)return '竖屏';
      if(o.hideSeen&&i.watched)return '已观看';
      if(i.duration!==null&&i.duration<o.minDuration)return '时长不足';
      if(o.maxDuration&&i.duration!==null&&i.duration>o.maxDuration)return '时长过长';
      if(i.play!=null&&i.play<o.minViews)return '播放量不足';
      return '';
    }
    return {info,reason};
  }

let initial,defaults,busy=false;
const controls={},deps={},modes={},boxes=[];
const menu={
 feedSort:{original:'原始顺序',views:'播放量优先',long:'时长从长到短',short:'时长从短到长'},
 entryPosition:{after:'设置之后',first:'分组首位',last:'分组末尾'},
 panelTheme:{auto:'跟随系统',dark:'深色',light:'浅色'},accent:{pink:'樱花粉',blue:'海蓝',jade:'青绿',violet:'紫罗兰'}
};
const orderNames={channelOrder:{live:'直播',promo:'推荐',bangumi:'番剧',hot:'热门',film:'影视'},quickOrder:{offline:'离线缓存',history:'历史记录',fav:'我的收藏',later:'稍后再看'}};
const maxInput={minViews:10000000000,minDuration:86400,maxDuration:86400};
function showStatus(text,warn=false){$('status').textContent=text;$('status').className=warn?'warn':'';}
function make(tag,props,parent){const el=document.createElement(tag);Object.assign(el,props);if(parent)parent.appendChild(el);return el;}
function controlValue(k){
 const el=controls[k];
 if(modes[k]==='switch')return el.checked;
 if(modes[k]==='num')return el.validity&&el.validity.badInput?NaN:Number(el.value||0);
 return el.value;
}
function values(){const d={};for(const k of Object.keys(controls))d[k]=controlValue(k);return d;}
function dirty(){return !!initial&&Object.keys(controls).some(k=>controlValue(k)!==initial[k]);}
function errorIn(d){
 if(!d||!defaults||typeof d!=='object'||Array.isArray(d)||Object.keys(d).length!==Object.keys(defaults).length)return '配置项目不完整，请使用本版本的备份';
 for(const k of Object.keys(defaults)){
  if(typeof d[k]!==typeof defaults[k])return '配置格式不正确';
  if(modes[k]==='num'&&(!Number.isSafeInteger(d[k])||d[k]<0||d[k]>maxInput[k]))return '时长限 0–86400 秒，播放量限 0–100 亿，请填写整数';
  if(modes[k]==='text'&&(d[k].length>1200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(d[k])))return '每份名单最多 1200 个字符，请检查特殊字符';
  if(menu[k]&&!Object.keys(menu[k]).includes(d[k]))return '未知选项';
  if(orderNames[k]&&!(k==='quickOrder'&&d[k]==='server')&&Object.keys(orderNames[k]).sort().join()!==d[k].split(',').sort().join())return '排序项目有误';
 }
 if(d.maxDuration&&d.minDuration>d.maxDuration)return '最长时长需大于等于最短时长，0 表示不限';
 return '';
}
function sync(){
 $('groups').disabled=busy||!initial;$('reset').disabled=busy||!initial;
 $('save').disabled=busy||!dirty()||!!errorIn(values());
 for(const k in deps){
   const off=!controls[deps[k]].checked;
   controls[k].disabled=off;
   controls[k].parentNode.classList.toggle('dim',off);
   if(modes[k]==='order')controls[k].parentNode.disabled=off;
 }
 document.documentElement.dataset.theme=controls.panelTheme.value||'auto';
 document.documentElement.dataset.accent=controls.accent.value||'pink';
 if(initial)sample();
}
function changed(){
 sync();
 const err=errorIn(values());
 showStatus(err||(dirty()?'有修改待保存':'设置未变化'),!!err);
}
function paintOrder(id){
 const el=controls[id],container=el.parentNode,items=container.querySelector('.sortBody');
 items.textContent='';
 const names=orderNames[id],list=el.value==='server'?Object.keys(names):el.value.split(',');
 if(id==='quickOrder'){
  const toggle=make('button',{type:'button',textContent:el.value==='server'?'当前跟随原顺序，改为自定义':'恢复原顺序'},items);
  toggle.onclick=()=>{el.value=el.value==='server'?Object.keys(names).join(','):'server';paintOrder(id);changed();};
  if(el.value==='server')return;
 }
 list.forEach((k,i)=>{
  const row=make('div',{className:'sortRow'},items);make('span',{textContent:names[k]},row);
  for(const dir of [-1,1]){
   const j=i+dir;
   const btn=make('button',{type:'button',textContent:dir<0?'↑':'↓',disabled:j<0||j>=list.length},row);
   btn.setAttribute('aria-label',(dir<0?'上移':'下移')+names[k]);
   btn.onclick=()=>{if(j<0||j>=list.length)return;[list[i],list[j]]=[list[j],list[i]];el.value=list.join(',');paintOrder(id);changed();};
  }
 });
}
function fill(data){
 for(const k in controls){
  if(modes[k]==='switch')controls[k].checked=data[k];
  else controls[k].value=String(data[k]);
  if(modes[k]==='order')paintOrder(k);
 }
 sync();
}
function build(){
 for(const [name,desc,path,rows] of groups){
  const box=make('details',{},$('groups'));
  box.innerHTML='<summary><span class="sym"><svg viewBox="0 0 24 24"><path d="'+path+'"/></svg></span><span><b>'+name+'</b><small>'+desc+'</small></span></summary><div class="rows"></div>';
  const wrap=box.lastElementChild;
  boxes.push([box,[name,desc,...rows.flat()].join(' ').toLowerCase()]);
  if(name==='推荐筛选')make('p',{className:'note',textContent:'默认只筛选首页。每行一项，也可用逗号分隔。先去广告，再检查优先保留、屏蔽名单和其他条件。'},wrap);
  for(const [id,title,note,parent,mode='switch'] of rows){
   const row=make(mode==='order'?'fieldset':'label',{className:mode==='order'?'sort':mode==='text'?'stack':''},wrap);
   const span=make('span',{textContent:title},row);
   if(note)make('small',{textContent:note},span);
   const el=make(mode==='select'?'select':mode==='text'?'textarea':'input',{id},row);
   modes[id]=mode;controls[id]=el;if(parent)deps[id]=parent;
   if(mode==='order'){el.type='hidden';make('div',{className:'sortBody'},row);continue;}
   if(mode==='select')for(const [value,textContent] of Object.entries(menu[id]))make('option',{value,textContent},el);
   if(mode==='num')Object.assign(el,{type:'number',inputMode:'numeric',min:'0',max:String(maxInput[id]),step:'1'});
   if(mode==='text')Object.assign(el,{maxLength:1200,rows:2,spellcheck:false,placeholder:id==='titleWords'?'每行一个关键词':id==='zoneBlock'?'分区全名或 ID':'UP 主全名或 UID'});
   if(mode==='switch'){el.type='checkbox';el.setAttribute('role','switch');}
   el.onchange=()=>{
    if(id==='strictAsync'&&el.checked&&!confirm('将移除整个异步推荐响应，包括正常视频卡片。确定继续？'))el.checked=false;
    changed();
   };
   if(mode==='num'||mode==='text')el.oninput=changed;
  }
  if(name==='推荐筛选'){
   const tryout=make('div',{id:'tryout'},wrap);
   make('p',{className:'note',textContent:'试筛一条视频。输入只用于本页预览，不随设置保存。'},tryout);
   for(const [id,title] of [['tryTitle','视频标题'],['tryAuthor','UP 主全名或 UID'],['tryZone','分区全名或 ID']]){
    make('input',{id,type:'text',placeholder:title,oninput:sample},tryout).setAttribute('aria-label',title);
   }
   const grid=make('div',{id:'sampleGrid'},tryout);
   for(const [id,title] of [['tryDuration','时长（秒）'],['tryViews','播放量']]){
    make('input',{id,type:'number',min:0,inputMode:'numeric',placeholder:title,oninput:sample},grid).setAttribute('aria-label',title);
   }
   make('output',{id:'tryMsg'},tryout);
  }
  if(name==='视频播放')make('p',{className:'note',textContent:'暂停广告固定拦截。暂停后可在命中记录中查看 PlayPause。'},wrap);
  if(name==='外观与备份'){
   make('p',{className:'note',textContent:'备份含当前选项、关键词和名单，不含命中记录。导入后检查设置，再点保存。'},wrap);
   make('textarea',{id:'backupText',placeholder:'在这里粘贴 1.3 配置，或点下方导出',maxLength:65536,spellcheck:false},wrap).setAttribute('aria-label','设置备份');
   const buttons=make('div',{className:'tools'},wrap);
   for(const [id,textContent] of [['exportCfg','导出配置'],['importCfg','导入配置']])make('button',{id,textContent,type:'button'},buttons);
  }
  if(name==='通用')make('p',{className:'note',textContent:'沿用默认搜索词、番剧推广卡、活动素材、会员广告上报与漫画活动的固定规则。停用此资源可关闭全部功能。'},wrap);
 }
}
function sample(){
 const fields=['tryTitle','tryAuthor','tryZone','tryDuration','tryViews'];
 if(!fields.some(id=>$(id).value)){$('tryMsg').textContent='填入任意一项即可试筛';return;}
 const author=$('tryAuthor').value.trim(),zone=$('tryZone').value.trim(),f=filtersFor(values());
 const info=f.info({card_goto:'av',title:$('tryTitle').value,owner:{name:author,mid:author.replace(/^uid[:：]?/i,'')},args:{rname:zone,rid:zone},duration:$('tryDuration').value,play:$('tryViews').value});
 const r=f.reason(info);$('tryMsg').textContent=r?'将隐藏 · '+r:'按已填内容会保留';
}
function preset(mode){
 const patch={hideVertical:false,hideLive:false,hideArticles:false,hidePGC:false,hideSeen:false,dedupe:false,minDuration:0,maxDuration:0,minViews:0,feedSort:'original',hideReason:false};
 if(mode==='focus')Object.assign(patch,{hideVertical:true,hideLive:true,hideArticles:true,hidePGC:true,hideSeen:true,dedupe:true,hideReason:true});
 if(mode==='longform')Object.assign(patch,{minDuration:600,hideVertical:true,hideLive:true,dedupe:true,feedSort:'long'});
 fill(Object.assign(values(),patch));showStatus(({daily:'恢复常规时长、类型和排序',focus:'减少竖屏、直播、已看等卡片',longform:'优先 10 分钟以上视频，隐藏直播和竖屏'})[mode]+'，名单保留，点保存生效');
}
async function api(action,config){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
 try {
  const r=await fetch('/qx-bili-assistant/local',{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json','X-Bili-Assistant':'1.3'},body:JSON.stringify({action,config}).replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))});
  if(!r.ok)throw Error();
  const d=await r.json();if(!d.ok||d.version!=='1.3'||!d.options||!d.defaults||!d.hits)throw Error();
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
   right.classList.add(/^(已|共 )/.test(item.result)?'okay':'warn');
   const t=document.createElement('small');t.textContent=item.host+' · '+(date.getMonth()+1)+'/'+date.getDate()+' '+date.toTimeString().slice(0,8);right.appendChild(t);
  } else {right.textContent='未命中';right.style.color='var(--muted)';}
  $('hits').appendChild(row);
 }
 $('brief').textContent=d.options.diagnostics?'异步推荐 '+(h.AIRelateAsync?.n||0)+' 次 · 暂停 '+(h.PlayPause?.n||0)+' 次':'记录已暂停';
 $('advice').textContent=!d.options.diagnostics?'当前显示之前的记录。':!h.AIRelateAsync&&!h.PlayPause?'先打开新视频并暂停至少 5 秒，再刷新记录。若两项始终未命中，可试用配套回退分流。':'次数表示规则收到请求或响应。若仍有广告，请记录对应接口的结果和时间。';
}
async function run(action){
 if(busy)return;
 if(action==='save'&&errorIn(values()))return showStatus(errorIn(values()),true);
 busy=true;sync();
 try{
  const d=await api(action,action==='save'?values():undefined);
  if(action==='save'&&Object.keys(controls).some(k=>d.options[k]!==controlValue(k)))throw Error();
  if(Object.keys(d.defaults).length!==Object.keys(controls).length||Object.keys(controls).some(k=>typeof d.options[k]!==typeof d.defaults[k]))throw Error();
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

build();
for(const k of ['daily','longform','focus'])$(k).onclick=()=>preset(k);
$('find').oninput=()=>{
 const q=$('find').value.trim().toLowerCase();
 let count=0;
 for(const [box,index] of boxes){box.hidden=!!q&&!index.includes(q);box.open=!!q&&!box.hidden;if(!box.hidden)count++;}
 $('missing').hidden=count>0;$('presets').hidden=!!q;
};
$('exportCfg').onclick=async()=>{
 const data=values(),err=errorIn(data);
 if(err)return showStatus(err,true);
 const text=JSON.stringify({format:'BiliAssistant-1.3',options:data},null,2);
 $('backupText').value=text;
 try{await navigator.clipboard.writeText(text);showStatus('备份已复制，含个人筛选名单，请妥善保管');}
 catch(_){$('backupText').focus();$('backupText').select();showStatus('备份已生成，请长按文本框复制');}
};
$('importCfg').onclick=()=>{
 try{
  const b=JSON.parse($('backupText').value);
  if(!b||b.format!=='BiliAssistant-1.3')throw Error();
  const err=errorIn(b.options);if(err)return showStatus(err,true);
  if(!confirm('将覆盖当前编辑中的设置和名单。'+(b.options.strictAsync?'该配置会清空异步推荐。':'')+'确认导入？'))return;
  fill(b.options);showStatus(dirty()?'已导入，检查后点保存生效':'已导入，与当前设置相同');
 }catch(_){showStatus('无法导入，请粘贴完整的 1.3 备份',true);}
};
run('load');
</script></body></html>`;}
})();
