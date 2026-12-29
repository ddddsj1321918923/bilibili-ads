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
    if (has(x,'banner_item')||has(x,'ad_info')) return true;
    return [x.card_goto,x.goto,x.card_type].some(v=>typeof v==='string'&&AD.test(v));
  }
  // Explicit promotion routes, keeping regular live/video cards rather than
  // assuming all unfamiliar card types are ads.
  const AD=/^ad(?:_|$)/i;
  function cleanFeed(d) {
    return filter(d,'items',x=>!adItem(x));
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
      const list=order.map((p,i)=>keys[i]&&d.tab.find(x=>isObject(x)&&p(x))).filter((x,i,a)=>x&&a.indexOf(x)===i);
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
    return changed;
  }
  function cleanProfile(d,ipad) {
    const ids=new Set([396,397,398,399,402,404,407,410,425,426,427,428,430,432,433,434,494,495,496,497,500,501,2830,3072,3084,4001,4021,4022]);
    const quick={396:'offline',494:'offline',397:'history',495:'history',398:'fav',496:'fav',4001:'fav',399:'later',497:'later',3084:'later'};
    const titles={'历史记录':'history','离线缓存':'offline','我的收藏':'fav','稍后再看':'later','设置':'setting','联系客服':'help'};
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
    }
    if(opt.vipPromo) for(const k of ['vip_section','vip_section_v2']) remove(d,k);
    if(opt.profileTips) for(const k of ['live_tip','answer']) emptyObject(d,k);
    const index=target.findIndex(setting);
    const icon=(index>=0&&target[index].icon)||'https://i0.hdslb.com/bfs/archive/e932404f2ee62e075a772920019e9fbdb4b5656a.png';
    target.splice(index<0?0:index+1,0,{id:129512293,title:'B站助手',uri:'bilibili://web/general?url='+encodeURIComponent(BASE),
      icon,common_op_item:{},corner_pixel:0,biz_type:0,need_login:0,display:1});
    return true;
  }
  function cleanJSONView(d) {
    let changed=false;
    if(opt.stripCM) for(const k of ['cm','cms','cm_config','cm_under_player','cm_ipad','ad_info']) changed=remove(d,k)||changed;
    if(opt.related) for (const key of ['relates','list','items']) changed=filter(d,key,x=>!isObject(x)||!(adItem(x)||x.goto==='cm'||x.cm||x.cm_stock||x.is_ad===1))||changed;
    return changed;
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
    if (kind!=='profile' && kind!=='navigation' && kind!=='jsonView' && !opt[kind]) return false;
    if (kind==='pgcRelated') return cleanPgcRelated(root);
    if (kind==='pgcPage') return cleanPgcPage(root);
    const d=root.data;
    if (!isObject(d)) return false;
    switch(kind) {
      case 'splash':return cleanSplash(d);
      case 'story':case 'feed':return cleanFeed(d);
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
  const metric=kind==='profile'?'Mine':kind==='jsonView'?'JSONView':null;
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
  if(metric) record(metric,result,host);
  $done(out);
})();
