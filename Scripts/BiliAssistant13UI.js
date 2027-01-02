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
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const MAX_JSON = 4 * 1024 * 1024;
  function route(url) {
    const match = /^https?:\/\/(app\.bilibili\.com|app\.biliapi\.(?:net|com)|api\.bilibili\.com|api\.live\.bilibili\.com)(\/[^?#]*)(?:\?[^#]*)?$/i.exec(url || '');
    if (!match) return '';
    const host=match[1].toLowerCase(), p=match[2];
    if (host.startsWith('app.')) {
      if (p==='/x/v2/view'||p==='/x/v2/view/relates') return 'jsonView';
      if (p==='/x/v2/splash/list'||p==='/x/v2/splash/show') return 'splash';
      if (p==='/x/v2/feed/index') return 'feed';
      if (/^\/x\/v2\/feed\/index\/(?:relate\/)?story(?:\/cart)?$/.test(p)) return 'story';
      if (p==='/x/resource/show/tab'||p==='/x/resource/show/tab/v2') return 'navigation';
      if (p==='/x/v2/account/mine'||p==='/x/v2/account/mine/ipad') return 'profile';
      if (p==='/x/resource/top/activity') return 'topActivity';
      if (p==='/x/v2/search/square') return 'searchSquare';
    }
    if (host==='api.bilibili.com') {
      if (p==='/pgc/season/app/related/recommend') return 'pgcRelated';
      if (p==='/pgc/page/bangumi'||p==='/pgc/page/cinema/tab') return 'pgcPage';
    }
    if (host==='api.live.bilibili.com') {
      if (/^\/xlive\/e-commerce-interface\/v\d+\/ecommerce-user\/get_shopping_info$/.test(p)) return 'shopping';
      if (p==='/xlive/app-room/v1/index/getInfoByRoom') return 'liveRoom';
      if (p==='/xlive/app-interface/v2/index/feed') return 'liveFeed';
    }
    return '';
  }
  function filter(o,k,keep) {
    if (!isObject(o)||!Array.isArray(o[k])) return false;
    const old=o[k], next=old.filter(keep);
    if (old.length===next.length) return false;
    o[k]=next; return true;
  }
  function clear(o,k) {
    if (!isObject(o)||!Array.isArray(o[k])||!o[k].length) return false;
    o[k]=[];return true;
  }
  function remove(o,k) {
    if (!isObject(o)||!has(o,k)) return false;
    delete o[k];return true;
  }
  function emptyObject(o,k) {
    if (!isObject(o)||!isObject(o[k])||!Object.keys(o[k]).length) return false;
    o[k]={};return true;
  }
  function cleanSplash(d) {
    // Lite/full both suppress the startup-ad list/show. Preserve response envelope.
    let changed=false;
    for (const k of ['list','show','keep_ids']) changed=clear(d,k)||changed;
    return changed;
  }
  function adItem(x) {
    if (!isObject(x)) return false;
    if ((Array.isArray(x.banner_item)?x.banner_item.length:!!x.banner_item)||!!x.ad_info) return true;
    return [x.card_goto,x.goto,x.card_type].some(v=>typeof v==='string'&&AD.test(v));
  }
  // Explicit promotion routes, keeping regular live/video cards rather than
  // assuming all unfamiliar card types are ads.
  const AD=/^ad(?:_|$)/i;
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

  const filterRules=filtersFor(opt);
  let feedSummary='';
  function cleanFeed(d,kind) {
    let changed=false;
    if(kind==='feed'&&isObject(d.config)){
      for(const [k,on] of [['autoplay_card',opt.noAutoPlay],['show_inline_danmaku',opt.noInlineDM]]){
        if(on&&has(d.config,k)&&(d.config[k]===1||d.config[k]===true)){
          d.config[k]=typeof d.config[k]==='boolean'?false:0;changed=true;
        }
      }
    }
    const scoped=kind==='feed'||kind==='story'&&opt.alsoStory||kind==='jsonView'&&opt.alsoJSON;
    const dropAds=kind==='jsonView'?opt.related:opt[kind];
    const keys=kind==='jsonView'?['relates','list','items']:['items'];
    let count=0,ads=0,hidden=0,dups=0,found=false;
    for(const key of keys){
      if(!Array.isArray(d[key]))continue;
      found=true;
      const next=[],seen=new Set(),slots=[],ranked=[];
      const sortBy=opt.feedSort==='views'?'play':'duration';
      for(const x of d[key]){
        count++;
        if(!isObject(x)){next.push(x);continue;}
        const ad=adItem(x)||x.card_type==='cm_v1'||x.goto==='cm'||!!x.cm||!!x.cm_stock||x.is_ad===1||x.is_ad===true;
        if(ad&&dropAds){ads++;continue;}
        if(!scoped||ad){next.push(x);continue;}
        const i=filterRules.info(x);
        if(filterRules.reason(i)){hidden++;continue;}
        if(opt.dedupe&&i.key&&seen.has(i.key)){dups++;continue;}
        if(i.key)seen.add(i.key);
        if(opt.hideReason)for(const field of ['rcmd_reason','rcmd_reason_style','top_rcmd_reason','bottom_rcmd_reason','top_rcmd_reason_style','bottom_rcmd_reason_style'])changed=remove(x,field)||changed;
        if(kind==='feed'&&opt.feedSort!=='original'&&i.video&&i[sortBy]!=null){
          slots.push(next.length);ranked.push({x,idx:next.length,value:i[sortBy]});
        }
        next.push(x);
      }
      if(slots.length>1){
        ranked.sort((a,b)=>(opt.feedSort==='short'?1:-1)*(a.value-b.value)||a.idx-b.idx);
        slots.forEach((j,n)=>{if(next[j]!==ranked[n].x)changed=true;next[j]=ranked[n].x;});
      }
      if(next.length!==d[key].length||changed){d[key]=next;changed=true;}
    }
    if(kind!=='jsonView')feedSummary=found?('共 '+count+' · 广告 '+ads+' · 筛除 '+hidden+' · 重复 '+dups):'未识别列表';
    return changed;
  }
  function quiet(items){
    if(!opt.quietBadges||!Array.isArray(items))return false;
    let changed=false;
    for(const x of items){
      if(!isObject(x))continue;
      for(const k of ['red_dot','global_red_dot','show_red_dot','has_red_dot','reddot','is_red_dot']){
        if(x[k]===true||x[k]===1||x[k]==='1'){x[k]=x[k]===true?false:x[k]===1?0:'0';changed=true;}
      }
    }
    return changed;
  }
  function cleanNavigation(d) {
    let changed=false;
    // The current HAR has /tab/v2, using IDs 3502, 3503, 3510.
    // Reuse real server items; never construct artificial deeplinks or IDs.
    const order=[
      x=>x.id===39||x.uri==='bilibili://live/home',
      x=>x.id===40||x.uri==='bilibili://pegasus/promo',
      x=>x.tab_id==='bangumi'||[545,774,3502].includes(x.id),
      x=>x.tab_id==='hottopic'||x.id===41,
      x=>x.tab_id==='film'||x.uri==='bilibili://pgc/cinema-tab'||[151,3503].includes(x.id)
    ];
    if (opt.navigation && Array.isArray(d.tab)) {
      const keys=[opt.liveTab,true,opt.bangumiTab,opt.hotTab,opt.filmTab];
      const list=opt.channelOrder.split(',').map(key=>orders.channelOrder.indexOf(key)).map(i=>keys[i]&&d.tab.find(x=>isObject(x)&&order[i](x))).filter((x,i,a)=>x&&a.indexOf(x)===i);
      if (list.length>=1&&list.some(order[1])) {
        const next=list.map((x,i)=>has(x,'pos')?Object.assign({},x,{pos:i+1}):x);
        if (JSON.stringify(d.tab)!==JSON.stringify(next)) {d.tab=next;changed=true;}
      }
    }
    if (opt.top && Array.isArray(d.top)) {
      const keep=d.top.filter(x=>isObject(x)&&(x.id===481||x.id===3510||
        (typeof x.tab_id==='string'&&x.tab_id.indexOf('消息')>=0)||
        (typeof x.uri==='string'&&x.uri.indexOf('/im_home')>=0)));
      if (keep.length&&keep.length!==d.top.length) {
        d.top=keep.map((x,i)=>has(x,'pos')?Object.assign({},x,{pos:i+1}):x);changed=true;
      }
    }
    if (opt.bottom && Array.isArray(d.bottom)) {
      const known=new Set([177,178,179,181,102,104,106,486,488,489]);
      const keep=d.bottom.filter(x=>{
        if (!isObject(x)) return false;
        if (!opt.dynamic && (x.tab_id==='dynamic'||x.name==='动态'||x.id===179||x.uri==='bilibili://following/home')) return false;
        return known.has(x.id)||['home','dynamic','mine','我的Bottom'].includes(x.tab_id)||['首页','动态','我的'].includes(x.name);
      });
      const hasHome=keep.some(x=>x.id===177||x.tab_id==='home'||x.name==='首页');
      const hasMine=keep.some(x=>x.id===181||['mine','我的Bottom'].includes(x.tab_id)||x.name==='我的');
      if (hasHome&&hasMine&&keep.length!==d.bottom.length) {
        d.bottom=keep.map((x,i)=>has(x,'pos')?Object.assign({},x,{pos:i+1}):x);changed=true;
      }
    }
    for(const k of ['top','bottom','tab'])changed=quiet(d[k])||changed;
    return changed;
  }
  function cleanProfile(d,ipad) {
    const ids=new Set([396,397,398,399,402,404,407,410,425,426,427,428,430,432,433,434,494,495,496,497,500,501,2830,3072,3084,4001,4021,4022]);
    const quick={396:'offline',494:'offline',397:'history',495:'history',398:'fav',496:'fav',4001:'fav',399:'later',497:'later',3084:'later'};
    const titles={'历史记录':'history','离线缓存':'offline','我的收藏':'fav','稍后再看':'later','设置':'setting','联系客服':'help'};
    const quickKey=x=>isObject(x)?(titles[x.title]||quick[x.id]):undefined;
    const setting=x=>isObject(x)&&(x.uri==='bilibili://user_center/setting'||x.title==='设置');
    const our=x=>isObject(x)&&(x.uri===BASE||x.uri==='bilibili://web/general?url='+encodeURIComponent(BASE));
    const lists=Array.isArray(d.sections_v2)?d.sections_v2:null;
    let target,sections;
    if (ipad&&Array.isArray(d.ipad_more_sections)) {
      sections=['ipad_upper_sections','ipad_recommend_sections','ipad_more_sections'].filter(k=>Array.isArray(d[k])).map(k=>({items:d[k]}));
      target=d.ipad_more_sections;
    } else if (lists) {
      if (!opt.creator) d.sections_v2=lists.filter(sec=>!(sec && (sec.title==='创作中心'||sec.up_title==='创作中心') && !((sec.items||[]).some(setting))));
      sections=d.sections_v2.filter(sec=>isObject(sec)&&Array.isArray(sec.items));
      let more=sections.find(s=>s.title==='更多服务')||sections.find(s=>s.items.some(setting));
      if(!more){more={title:'更多服务',style:2,button:{},items:[]};d.sections_v2.push(more);sections.push(more);}
      target=more.items;
    } else return false;
    for (const sec of sections) {
      const curated=opt.profile&&sec.items.some(x=>isObject(x)&&ids.has(x.id));
      if (curated) {
        emptyObject(sec,'button');
        for(const k of ['be_up_title','tip_icon','tip_title']) remove(sec,k);
      }
      for(let j=sec.items.length-1;j>=0;j--){
        const x=sec.items[j];
        if(!isObject(x)) continue;
        if(our(x)){sec.items.splice(j,1);continue;}
        if(setting(x)) continue;
        const key=titles[x.title]||quick[x.id];
        if((key&&opt[key]===false)||(curated&&!ids.has(x.id)&&!key)) sec.items.splice(j,1);
      }
      quiet(sec.items);
      if(opt.quickOrder!=='server'){
        const order=opt.quickOrder.split(',');
        const rows=sec.items.filter(x=>order.includes(quickKey(x))).sort((a,b)=>order.indexOf(quickKey(a))-order.indexOf(quickKey(b)));
        let cursor=0;
        sec.items.forEach((x,j)=>{if(order.includes(quickKey(x)))sec.items[j]=rows[cursor++];});
      }
    }
    if(opt.vipPromo) for(const k of ['vip_section','vip_section_v2']) remove(d,k);
    if(opt.profileTips) for(const k of ['live_tip','answer']) emptyObject(d,k);
    const index=target.findIndex(setting);
    const icon=(index>=0&&target[index].icon)||'https://i0.hdslb.com/bfs/archive/e932404f2ee62e075a772920019e9fbdb4b5656a.png';
    const position=opt.entryPosition==='first'?0:opt.entryPosition==='last'?target.length:index<0?0:index+1;
    target.splice(position,0,{id:129512293,title:'B站助手',uri:'bilibili://web/general?url='+encodeURIComponent(BASE),
      icon,common_op_item:{},corner_pixel:0,biz_type:0,need_login:0,display:1});
    return true;
  }
  function cleanJSONView(d) {
    let changed=false;
    if(opt.stripCM) for(const k of ['cm','cms','cm_config','cm_under_player','cm_ipad','ad_info']) changed=remove(d,k)||changed;
    if(opt.hideRelated){
      for(const k of ['relates','list','items'])changed=clear(d,k)||changed;
      return changed;
    }
    return cleanFeed(d,'jsonView')||changed;
  }
  function cleanTop(d) {
    if (!isObject(d.online)||typeof d.online.icon!=='string'||!d.online.icon) return false;
    d.online.icon='';return true;
  }
  function cleanSearch(root) {
    const d=root.data;
    if (!isObject(d)) return false;
    if (d.type==='history') return false;
    // Search-square is the discovery page, not the search-result or comment API.
    if (has(d,'type')||has(d,'modules')||has(d,'trending')||has(d,'hotword')) {
      const history={type:'history',title:'搜索历史',search_hotword_revision:2};
      for (const k of ['history','history_list','search_history']) if (has(d,k)) history[k]=d[k];
      root.data=history;return true;
    }
    return false;
  }
  function cleanPgcRelated(root) {
    const result=isObject(root.result)?root.result:root.data;
    return filter(result,'cards',x=>!isObject(x)||Number(x.type)!==2);
  }
  function cleanPgcPage(root) {
    const d=isObject(root.result)?root.result:root.data;
    if (!isObject(d)||!Array.isArray(d.modules)) return false;
    let changed=false;
    for (const m of d.modules) {
      if (!isObject(m)) continue;
      const style=String(m.style||'').toLowerCase();
      if ([1283,241,1441,1284].includes(m.module_id)||style.startsWith('tip')) {
        changed=clear(m,'items')||changed;
      } else if (style.startsWith('banner')) {
        changed=filter(m,'items',x=>!isObject(x)||typeof x.link!=='string'||x.link.indexOf('play')>=0)||changed;
      } else if (style.startsWith('function')) {
        changed=filter(m,'items',x=>!isObject(x)||typeof x.blink!=='string'||x.blink.indexOf('bilibili.com')<0)||changed;
      }
    }
    return changed;
  }
  function cleanShopping(d) {
    let changed=false;
    for (const k of ['shopping_card_detail','bubbles_detail','recommend_card_detail','selected_goods']) changed=emptyObject(d,k)||changed;
    return clear(d,'h5jump_popup')||changed;
  }
  function cleanLiveRoom(d) {
    let changed=false;
    if (has(d,'activity_banner_info')&&d.activity_banner_info!==null) {d.activity_banner_info=null;changed=true;}
    if (isObject(d.shopping_info)&&d.shopping_info.is_show!==0) {d.shopping_info.is_show=0;changed=true;}
    return filter(d.new_tab_info,'outer_list',x=>!isObject(x)||Number(x.biz_id)!==33)||changed;
  }
  function transform(kind,root) {
    if (!isObject(root)||root.code!==0) return false;
    if (!['profile','navigation','jsonView','feed','story'].includes(kind) && !opt[kind]) return false;
    if (kind==='pgcRelated') return cleanPgcRelated(root);
    if (kind==='pgcPage') return cleanPgcPage(root);
    const d=root.data;
    if (!isObject(d)) return false;
    switch(kind) {
      case 'splash':return cleanSplash(d);
      case 'story':case 'feed':return cleanFeed(d,kind);
      case 'jsonView':return cleanJSONView(d);
      case 'navigation':return cleanNavigation(d);
      case 'profile':return cleanProfile(d,$request.url.split('?')[0].endsWith('/ipad'));
      case 'topActivity':return cleanTop(d);
      case 'searchSquare':return cleanSearch(root);
      case 'shopping':return cleanShopping(d);
      case 'liveRoom':return cleanLiveRoom(d);
      case 'liveFeed':return filter(d,'card_list',x=>!isObject(x)||x.card_type!=='banner_v1');
      default:return false;
    }
  }

  const kind=route($request.url);
  const host=($request.url.split('/')[2]||'').toLowerCase();
  const metric=({profile:'Mine',jsonView:'JSONView',feed:'Feed',story:'Story',navigation:'Navigation'})[kind];
  let out={},result='未改动';
  try {
    const ct=header($response.headers,'content-type');
    const body=$response.body;
    if (!kind||($response.statusCode&&Number($response.statusCode)!==200)) result='状态异常';
    else if ((ct&&!/(?:application\/json|\+json|text\/(?:plain|json))(?:\s*;|$)/i.test(ct))||typeof body!=='string'||body.length>MAX_JSON) result='格式不符';
    else {
      const obj=JSON.parse(body);
      if(transform(kind,obj)){out.body=JSON.stringify(obj);result=kind==='profile'?'已写入入口':'已过滤';}
      else if(kind==='profile') result='未识别菜单';
    }
  }catch(e){result='解析失败';}
  if(metric) record(metric,feedSummary||result,host);
  $done(out);
})();
