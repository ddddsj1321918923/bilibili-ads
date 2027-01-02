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
/* tiny-inflate, adapted for bounded QX gzip decoding (input/output checks).
https://github.com/foliojs/tiny-inflate/blob/f4999b9c77263a97eb3a6942be247ece85a3d457/index.js
MIT License

Copyright (c) 2015-present Devon Govett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
var TINF_OK = 0;
var TINF_DATA_ERROR = -3;
function Tree() {
  this.table = new Uint16Array(16);   /* table of code length counts */
  this.trans = new Uint16Array(288);  /* code -> symbol translation table */
}
function Data(source, dest) {
  this.source = source;
  this.sourceIndex = 0;
  this.tag = 0;
  this.bitcount = 0;
  this.dest = dest;
  this.destLen = 0;
  this.ltree = new Tree();  /* dynamic length/symbol tree */
  this.dtree = new Tree();  /* dynamic distance tree */
}
/* --------------------------------------------------- *
 * -- uninitialized global data (static structures) -- *
 * --------------------------------------------------- */
var sltree = new Tree();
var sdtree = new Tree();
/* extra bits and base tables for length codes */
var length_bits = new Uint8Array(30);
var length_base = new Uint16Array(30);
/* extra bits and base tables for distance codes */
var dist_bits = new Uint8Array(30);
var dist_base = new Uint16Array(30);
/* special ordering of code length codes */
var clcidx = new Uint8Array([
  16, 17, 18, 0, 8, 7, 9, 6,
  10, 5, 11, 4, 12, 3, 13, 2,
  14, 1, 15
]);
/* used by tinf_decode_trees, avoids allocations every call */
var code_tree = new Tree();
var lengths = new Uint8Array(288 + 32);
/* ----------------------- *
 * -- utility functions -- *
 * ----------------------- */
/* build extra bits and base tables */
function tinf_build_bits_base(bits, base, delta, first) {
  var i, sum;
  /* build bits table */
  for (i = 0; i < delta; ++i) bits[i] = 0;
  for (i = 0; i < 30 - delta; ++i) bits[i + delta] = i / delta | 0;
  /* build base table */
  for (sum = first, i = 0; i < 30; ++i) {
    base[i] = sum;
    sum += 1 << bits[i];
  }
}
/* build the fixed huffman trees */
function tinf_build_fixed_trees(lt, dt) {
  var i;
  /* build fixed length tree */
  for (i = 0; i < 7; ++i) lt.table[i] = 0;
  lt.table[7] = 24;
  lt.table[8] = 152;
  lt.table[9] = 112;
  for (i = 0; i < 24; ++i) lt.trans[i] = 256 + i;
  for (i = 0; i < 144; ++i) lt.trans[24 + i] = i;
  for (i = 0; i < 8; ++i) lt.trans[24 + 144 + i] = 280 + i;
  for (i = 0; i < 112; ++i) lt.trans[24 + 144 + 8 + i] = 144 + i;
  /* build fixed distance tree */
  for (i = 0; i < 5; ++i) dt.table[i] = 0;
  dt.table[5] = 32;
  for (i = 0; i < 32; ++i) dt.trans[i] = i;
}
/* given an array of code lengths, build a tree */
var offs = new Uint16Array(16);
function tinf_build_tree(t, lengths, off, num) {
  var i, sum;
  /* clear code length count table */
  for (i = 0; i < 16; ++i) t.table[i] = 0;
  /* scan symbol lengths, and sum code length counts */
  for (i = 0; i < num; ++i) t.table[lengths[off + i]]++;
  t.table[0] = 0;
  /* compute offset table for distribution sort */
  for (sum = 0, i = 0; i < 16; ++i) {
    offs[i] = sum;
    sum += t.table[i];
  }
  /* create code->symbol translation table (symbols sorted by code) */
  for (i = 0; i < num; ++i) {
    if (lengths[off + i]) t.trans[offs[lengths[off + i]]++] = i;
  }
}
/* ---------------------- *
 * -- decode functions -- *
 * ---------------------- */
/* get one bit from source stream */
function tinf_getbit(d) {
  /* check if tag is empty */
  if (!d.bitcount--) {
    if (d.sourceIndex>=d.source.length) throw Error('truncated');
    /* load next tag */
    d.tag = d.source[d.sourceIndex++];
    d.bitcount = 7;
  }
  /* shift bit out of tag */
  var bit = d.tag & 1;
  d.tag >>>= 1;
  return bit;
}
/* read a num bit value from a stream and add base */
function tinf_read_bits(d, num, base) {
  if (!num)
    return base;
  while (d.bitcount < 24) {
    d.tag |= d.source[d.sourceIndex++] << d.bitcount;
    d.bitcount += 8;
  }
  var val = d.tag & (0xffff >>> (16 - num));
  d.tag >>>= num;
  d.bitcount -= num;
  return val + base;
}
/* given a data stream and a tree, decode a symbol */
function tinf_decode_symbol(d, t) {
  while (d.bitcount < 24) {
    d.tag |= d.source[d.sourceIndex++] << d.bitcount;
    d.bitcount += 8;
  }
  var sum = 0, cur = 0, len = 0;
  var tag = d.tag;
  /* get more bits while code value is above sum */
  do {
    cur = 2 * cur + (tag & 1);
    tag >>>= 1;
    if (++len>15 || d.sourceIndex>d.source.length+3) throw Error('bad code');
    sum += t.table[len];
    cur -= t.table[len];
  } while (cur >= 0);
  d.tag = tag;
  d.bitcount -= len;
  return t.trans[sum + cur];
}
/* given a data stream, decode dynamic trees from it */
function tinf_decode_trees(d, lt, dt) {
  var hlit, hdist, hclen;
  var i, num, length;
  /* get 5 bits HLIT (257-286) */
  hlit = tinf_read_bits(d, 5, 257);
  /* get 5 bits HDIST (1-32) */
  hdist = tinf_read_bits(d, 5, 1);
  /* get 4 bits HCLEN (4-19) */
  hclen = tinf_read_bits(d, 4, 4);
  for (i = 0; i < 19; ++i) lengths[i] = 0;
  /* read code lengths for code length alphabet */
  for (i = 0; i < hclen; ++i) {
    /* get 3 bits code length (0-7) */
    var clen = tinf_read_bits(d, 3, 0);
    lengths[clcidx[i]] = clen;
  }
  /* build code length tree */
  tinf_build_tree(code_tree, lengths, 0, 19);
  /* decode code lengths for the dynamic trees */
  for (num = 0; num < hlit + hdist;) {
    var sym = tinf_decode_symbol(d, code_tree);
    switch (sym) {
      case 16:
        /* copy previous code length 3-6 times (read 2 bits) */
        if(!num) throw Error('bad tree');
        var prev = lengths[num - 1];
        for (length = tinf_read_bits(d, 2, 3); length; --length) {
          lengths[num++] = prev;
        }
        break;
      case 17:
        /* repeat code length 0 for 3-10 times (read 3 bits) */
        for (length = tinf_read_bits(d, 3, 3); length; --length) {
          lengths[num++] = 0;
        }
        break;
      case 18:
        /* repeat code length 0 for 11-138 times (read 7 bits) */
        for (length = tinf_read_bits(d, 7, 11); length; --length) {
          lengths[num++] = 0;
        }
        break;
      default:
        /* values 0-15 represent the actual code lengths */
        lengths[num++] = sym;
        break;
    }
  }
  if(num!==hlit+hdist||hlit>286||!lengths[256]) throw Error('tree');
  /* build dynamic trees */
  tinf_build_tree(lt, lengths, 0, hlit);
  tinf_build_tree(dt, lengths, hlit, hdist);
}
/* ----------------------------- *
 * -- block inflate functions -- *
 * ----------------------------- */
/* given a stream and two trees, inflate a block of data */
function tinf_inflate_block_data(d, lt, dt) {
  while (1) {
    var sym = tinf_decode_symbol(d, lt);
    /* check for end of block */
    if (sym === 256) {
      return TINF_OK;
    }
    if (sym < 256) {
      if(d.destLen>=d.dest.length) throw Error('limit');
      d.dest[d.destLen++] = sym;
    } else {
      var length, dist, offs;
      var i;
      sym -= 257;
      if(sym>28) throw Error('invalid match');
      /* possibly get more bits from length code */
      length = tinf_read_bits(d, length_bits[sym], length_base[sym]);
      dist = tinf_decode_symbol(d, dt);
      if(dist>29) throw Error('distance');
      /* possibly get more bits from distance code */
      offs = d.destLen - tinf_read_bits(d, dist_bits[dist], dist_base[dist]);
      if(offs<0||d.destLen+length>d.dest.length) throw Error('bad copy');
      /* copy match */
      for (i = offs; i < offs + length; ++i) {
        d.dest[d.destLen++] = d.dest[i];
      }
    }
  }
}
/* inflate an uncompressed block of data */
function tinf_inflate_uncompressed_block(d) {
  var length, invlength;
  var i;
  /* unread from bitbuffer */
  while (d.bitcount >= 8) {
    d.sourceIndex--;
    d.bitcount -= 8;
  }
  /* get length */
  length = d.source[d.sourceIndex + 1];
  length = 256 * length + d.source[d.sourceIndex];
  /* get one's complement of length */
  invlength = d.source[d.sourceIndex + 3];
  invlength = 256 * invlength + d.source[d.sourceIndex + 2];
  /* check length */
  if (length !== (~invlength & 0x0000ffff))
    return TINF_DATA_ERROR;
  d.sourceIndex += 4;
  if (d.destLen+length>d.dest.length || d.sourceIndex+length>d.source.length) throw Error('bad block');
  /* copy block */
  for (i = length; i; --i)
    d.dest[d.destLen++] = d.source[d.sourceIndex++];
  /* make sure we start next block on a byte boundary */
  d.bitcount = 0;
  return TINF_OK;
}
/* inflate stream from source to dest */
function tinf_uncompress(source, dest) {
  var d = new Data(source, dest);
  var bfinal, btype, res;
  do {
    /* read final block flag */
    bfinal = tinf_getbit(d);
    /* read block type (2 bits) */
    btype = tinf_read_bits(d, 2, 0);
    /* decompress block */
    switch (btype) {
      case 0:
        /* decompress uncompressed block */
        res = tinf_inflate_uncompressed_block(d);
        break;
      case 1:
        /* decompress block with fixed huffman trees */
        res = tinf_inflate_block_data(d, sltree, sdtree);
        break;
      case 2:
        /* decompress block with dynamic huffman trees */
        tinf_decode_trees(d, d.ltree, d.dtree);
        res = tinf_inflate_block_data(d, d.ltree, d.dtree);
        break;
      default:
        res = TINF_DATA_ERROR;
    }
    if (res !== TINF_OK || d.sourceIndex*8-d.bitcount>source.length*8)
      throw new Error('Data error');
  } while (!bfinal);
  if (d.destLen < d.dest.length) {
    if (typeof d.dest.slice === 'function')
      return d.dest.slice(0, d.destLen);
    else
      return d.dest.subarray(0, d.destLen);
  }
  return d.dest;
}
/* -------------------- *
 * -- initialization -- *
 * -------------------- */
/* build fixed huffman trees */
tinf_build_fixed_trees(sltree, sdtree);
/* build extra bits and base tables */
tinf_build_bits_base(length_bits, length_base, 4, 3);
tinf_build_bits_base(dist_bits, dist_base, 2, 1);
/* fix a special case */
length_bits[28] = 0;
length_base[28] = 258;

  // Use only the endpoints explicitly listed in the snippet. Never log the URL.
  const m=/^https?:\/\/(app\.bilibili\.com|app\.biliapi\.(?:net|com))\/bilibili\.app\.(viewunite|view)\.v1\.View\/(View|AIRelateAsync|RelatesFeed|PlayerRelates|ViewProgress|PlayPause)(?:\?|$)/.exec($request.url);
  if (!m) return $done({});
  const host=m[1],legacy=m[2]==='view',method=m[3],metric=legacy?'Legacy':method;
  if (method==='PlayPause' && !legacy) {
    record('PlayPause','已返回空帧',host);
    return $done({status:'HTTP/1.1 200 OK',headers:{'Content-Type':'application/grpc','grpc-status':'0','grpc-message':'','bili-status-code':'0','Cache-Control':'no-store'},bodyBytes:new Uint8Array(5).buffer});
  }
  const limit=4*1024*1024;
  function check(ok) {if(!ok)throw Error('unknown format');}
  function number(b,p,little) {return new DataView(b.buffer,b.byteOffset+p,4).getUint32(0,little);}
  function gunzip(b) {
    check(b.length>=18 && b[0]===31 && b[1]===139 && b[2]===8 && !(b[3]&224));
    const len=number(b,b.length-4,true);
    check(len<=limit);
    let i=10;
    if(b[3]&4)i+=2+b[i]+256*b[i+1];
    for(const bit of [8,16])if(b[3]&bit){while(i<b.length-8&&b[i])i++;i++;}
    if(b[3]&2)i+=2;
    check(i<b.length-8);
    const raw=tinf_uncompress(b.subarray(i,b.length-8),new Uint8Array(len));
    check(raw.length===len);
    let crc=-1;
    for(let j=0;j<len;j++){
      crc^=raw[j];for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    check((~crc>>>0)===number(b,b.length-8,true));
    return raw;
  }
  function join(parts) {
    let size=0;for(const part of parts)size+=part.length;
    check(size<=limit+8200);
    const out=new Uint8Array(size);let at=0;
    for(const part of parts){out.set(part,at);at+=part.length;}
    return out;
  }
  function vi(n){
    const bytes=[];
    while(n>=128){bytes.push((n&127)|128);n=Math.floor(n/128);}
    bytes.push(n);return new Uint8Array(bytes);
  }
  let budget=100000;
  // Preserve untouched protobuf fields, including unknown fields and 64-bit IDs, byte for byte.
  function walk(b,edit) {
    let p=0,copy=0;const parts=[];
    function read(){
      let x=0,mul=1;
      for(let i=0;i<10;i++){
        check(p<b.length);const v=b[p++];check(i<9||v<=1);
        x+=(v&127)*mul;if(v<128)return x;mul*=128;
      }
      throw Error('varint');
    }
    while(p<b.length){
      check(--budget>=0);
      const start=p,tag=read(),n=Math.floor(tag/8),wire=tag%8;
      check(n>0&&n<=536870911);
      let data,val;
      if(wire===0)val=read();
      else if(wire===1)p+=8;
      else if(wire===5)p+=4;
      else if(wire===2){const size=read();check(size<=b.length-p);data=b.subarray(p,p+size);p+=size;}
      else throw Error('wire');
      check(p<=b.length);
      const change=edit(n,data,val);
      if(change===undefined||change===data)continue;
      parts.push(b.subarray(copy,start));copy=p;
      if(change!==null){check(wire===2);parts.push(vi(tag),vi(change.length),change);}
    }
    if(!parts.length)return b;
    parts.push(b.subarray(copy));return join(parts);
  }
  function nested(b,nums,fn){
    return walk(b,(n,d)=>{if(d&&n===nums[0])return nums.length===1?fn(d):nested(d,nums.slice(1),fn);});
  }
  function typeIs(b,t){
    let yes=false;
    walk(b,(n,d,v)=>{if(n===1&&v===t)yes=true;});
    return yes;
  }
  function shortText(b) {return String.fromCharCode.apply(null,b.subarray(0,Math.min(b.length,128)));}
  function card(b){
    if(opt.hideRelated)return null;
    let ad=false;
    walk(b,(n,d,v)=>{
      if(legacy){
        if((n===7&&d&&(['cm','ad'].includes(shortText(d))||(opt.gameCard&&shortText(d)==='game')))||((n===28||n===32)&&d&&d.length))ad=true;
      }else if(n===1&&(v===5||(opt.gameCard&&v===4)||(opt.courseCard&&v===11)))ad=true;
      else if(n===6&&d&&d.length) {
        // A nested ad payload may be present without the usual card enum.
        if(hasText(d,'bilibili.ad.v1.SourceContentDto'))ad=true;
      }
    });
    return ad?null:b;
  }
  function hasText(b,s) {
    outer:for(let i=0;i<=b.length-s.length;i++){
      if(b[i]!==s.charCodeAt(0))continue;
      for(let j=1;j<s.length;j++)if(b[i+j]!==s.charCodeAt(j))continue outer;
      return true;
    }
    return false;
  }
  function moduleCards(b){return typeIs(b,28)?nested(b,[22,1],card):b;}
  const filterCards=opt.related||opt.hideRelated;
  function filterBody(b){
    if(method==='PlayPause')return new Uint8Array(0);
    if(method==='ViewProgress'){
      if(!opt.guide)return b;
      return legacy?nested(b,[1],()=>null):nested(b,[1,1],()=>null);
    }
    if(method==='RelatesFeed'||method==='PlayerRelates')return filterCards?nested(b,[1],card):b;
    if(legacy&&method==='View'){
      return walk(b,(n,d)=>{
        if(!d)return;
        if(opt.stripCM&&[30,31,41,48].includes(n))return null;
        if(opt.related&&n===10)return card(d);
      });
    }
    if(method==='AIRelateAsync'&&opt.strictAsync)return new Uint8Array(0);
    return walk(b,(n,d)=>{
      if(!d)return;
      if(method==='View'){
        if(n===7&&opt.stripCM)return null;
        if(n===5&&filterCards)return nested(d,[1],tab=>typeIs(tab,1)?nested(tab,[2,2],moduleCards):tab);
      } else if(method==='AIRelateAsync'){
        if(n===1&&opt.stripCM)return null;
        if(n===2&&filterCards)return nested(d,[1],moduleCards);
      }
    });
  }
  function handle(){
    const h=$response.headers||{},status=header(h,'grpc-status');
    if(($response.statusCode&&Number($response.statusCode)!==200)||(status&&status!=='0'))return ['上游异常',{}];
    if(!$response.bodyBytes)return ['无二进制响应',{}];
    const b=new Uint8Array($response.bodyBytes);
    if(!b.length)return ['空响应',{}];
    check(b.length<=limit);
    const ct=header(h,'content-type').toLowerCase().split(';')[0].trim();
    const plain=['application/protobuf','application/x-protobuf','application/vnd.google.protobuf'].includes(ct);
    if(!plain&&ct&&!['application/grpc','application/grpc+proto','application/grpc-web','application/grpc-web+proto','application/octet-stream'].includes(ct))return ['格式不符',{}];
    let raw=b,trailer;
    if(!plain){
      check(b.length>=5&&b[0]<=1);
      const end=5+number(b,1,false);check(end<=b.length);
      trailer=b.subarray(end);
      if(trailer.length){
        check(trailer.length>=5&&trailer.length<=8192&&trailer[0]===128&&number(trailer,1,false)===trailer.length-5);
        const t=String.fromCharCode.apply(null,trailer.subarray(5));
        if(!/(?:^|\r?\n)grpc-status:\s*0\s*(?:\r?\n|$)/i.test(t))return ['尾帧异常',{}];
      }
      raw=b.subarray(5,end);
      if(b[0]===1)raw=gunzip(raw);
    }
    if(!raw.length)return ['空响应',{}];
    const next=filterBody(raw);
    if(next===raw)return ['未改动',{}];
    let result=next;
    if(!plain){
      // Frame flag 0 marks this message uncompressed, even on gzip-capable connections.
      const head=new Uint8Array(5);new DataView(head.buffer).setUint32(1,next.length,false);
      result=join([head,next,trailer]);
    }
    const out={bodyBytes:result.buffer};
    if(!plain&&!status&&header($request.headers,'x-bili-moss-engine-type')==='1'){
      out.headers=Object.assign({},h,{'grpc-status':'0'});
    }
    return [method==='AIRelateAsync'&&opt.strictAsync?'已清空异步内容':'已过滤',out];
  }
  let res;
  try {res=handle();}catch(_){res=['格式未识别',{}];}
  record(metric,res[0],host);
  $done(res[1]);
})();
