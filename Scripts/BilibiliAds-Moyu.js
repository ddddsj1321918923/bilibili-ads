/* BiliBili Moyu-only - 1.0.0-test (2026-12-26)
 * Independently implemented JSON-only cleanup informed by ddgksf2013's
 * historical BilibiliAds.conf / BilibiliAdsLite.conf and the public Lite mirror.
 * No Belcheck, Protobuf, gRPC, fflate or remote runtime dependencies.
 * Source attribution and limitations: README-Moyu.md.
 */
(function () {
  'use strict';
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const MAX_JSON = 4 * 1024 * 1024;
  function route(url) {
    const match = /^https?:\/\/(app\.bilibili\.com|api\.bilibili\.com|api\.live\.bilibili\.com)(\/[^?#]*)(?:\?[^#]*)?$/i.exec(url || '');
    if (!match) return '';
    const host=match[1].toLowerCase(), p=match[2];
    if (host==='app.bilibili.com') {
      if (p==='/x/v2/splash/list'||p==='/x/v2/splash/show') return 'splash';
      if (p==='/x/v2/feed/index'||p==='/x/v2/feed/index/story') return 'feed';
      if (p==='/x/resource/show/tab'||p==='/x/resource/show/tab/v2') return 'navigation';
      if (p==='/x/v2/account/mine') return 'profile';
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
    return [x.card_goto,x.goto].some(v=>typeof v==='string'&&AD.test(v));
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
    if (Array.isArray(d.tab)) {
      const list=order.map(p=>d.tab.find(x=>isObject(x)&&p(x))).filter(Boolean);
      if (list.length>=2&&list.some(order[1])) {
        const next=list.map((x,i)=>has(x,'pos')?Object.assign({},x,{pos:i+1}):x);
        if (JSON.stringify(d.tab)!==JSON.stringify(next)) {d.tab=next;changed=true;}
      }
    }
    if (Array.isArray(d.top)) {
      const keep=d.top.filter(x=>isObject(x)&&(x.id===481||x.id===3510||
        (typeof x.tab_id==='string'&&x.tab_id.indexOf('消息')>=0)||
        (typeof x.uri==='string'&&x.uri.indexOf('/im_home')>=0)));
      if (keep.length&&keep.length!==d.top.length) {
        d.top=keep.map((x,i)=>has(x,'pos')?Object.assign({},x,{pos:i+1}):x);changed=true;
      }
    }
    if (Array.isArray(d.bottom)) {
      const known=new Set([177,178,179,181,102,104,106,486,488,489]);
      const keep=d.bottom.filter(x=>isObject(x)&&(known.has(x.id)||['home','dynamic','mine','我的Bottom'].includes(x.tab_id)));
      const hasHome=keep.some(x=>x.id===177||x.tab_id==='home');
      const hasMine=keep.some(x=>x.id===181||['mine','我的Bottom'].includes(x.tab_id));
      if (hasHome&&hasMine&&keep.length!==d.bottom.length) {
        d.bottom=keep.map((x,i)=>has(x,'pos')?Object.assign({},x,{pos:i+1}):x);changed=true;
      }
    }
    return changed;
  }
  function cleanProfile(d) {
    const allowed=new Set([396,397,398,399,402,404,407,410,425,426,427,428,430,432,433,434,494,495,496,497,500,501,2830,3072,3084]);
    let changed=false;
    if (Array.isArray(d.sections_v2)) {
      for (const sec of d.sections_v2) {
        if (!isObject(sec)||!Array.isArray(sec.items)) continue;
        // Only touch layouts sharing the known schema; leave unknown sections usable.
        if (!sec.items.some(x=>isObject(x)&&allowed.has(x.id))) continue;
        changed=filter(sec,'items',x=>!isObject(x)||allowed.has(x.id))||changed;
        changed=emptyObject(sec,'button')||changed;
        for (const k of ['be_up_title','tip_icon','tip_title']) changed=remove(sec,k)||changed;
      }
    }
    for (const k of ['vip_section','vip_section_v2']) changed=remove(d,k)||changed;
    for (const k of ['live_tip','answer']) changed=emptyObject(d,k)||changed;
    // Never alter authenticated VIP state or account entitlement.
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
    if (kind==='pgcRelated') return cleanPgcRelated(root);
    if (kind==='pgcPage') return cleanPgcPage(root);
    const d=root.data;
    if (!isObject(d)) return false;
    switch(kind) {
      case 'splash':return cleanSplash(d);
      case 'feed':return cleanFeed(d);
      case 'navigation':return cleanNavigation(d);
      case 'profile':return cleanProfile(d);
      case 'topActivity':return cleanTop(d);
      case 'searchSquare':return cleanSearch(root);
      case 'shopping':return cleanShopping(d);
      case 'liveRoom':return cleanLiveRoom(d);
      case 'liveFeed':return filter(d,'card_list',x=>!isObject(x)||x.card_type!=='banner_v1');
      default:return false;
    }
  }
  let output={};
  try {
    const kind=route($request.url);
    const body=$response.body;
    // Explicitly skip all non-JSON bodies and unsuccessful HTTP responses.
    const headers=$response.headers||{};
    const ctypeKey=Object.keys(headers).find(k=>k.toLowerCase()==='content-type');
    const ctype=ctypeKey?String(headers[ctypeKey]):'';
    if (kind&&(!$response.statusCode||Number($response.statusCode)===200)&&
       (!ctype||/(?:application\/json|\+json)(?:;|$)/i.test(ctype))&&typeof body==='string'&&body.length<=MAX_JSON) {
      const root=JSON.parse(body);
      if (transform(kind,root)) output={body:JSON.stringify(root)};
    }
  } catch (_) { /* Unknown JSON, errors or changed schema pass through. */ }
  $done(output);
})();
