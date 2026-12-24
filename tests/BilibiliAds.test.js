'use strict';

// Synthetic fixtures only. Never add captured responses, account data or tokens.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const source = fs.readFileSync(path.join(__dirname, '../Scripts/BilibiliAds.js'), 'utf8');
const APP = 'https://app.bilibili.com';
const GRPC = 'https://grpc.biliapi.net';
const TYPE = 'type.googleapis.com/bilibili.ad.v1.SourceContentDto';
const cat = (...parts) => Buffer.concat(parts.flat());
const utf8 = value => Buffer.from(value, 'utf8');

function varint(value) {
  const bytes = [];
  let n = BigInt(value);
  do {
    const byte = Number(n & 127n);
    n >>= 7n;
    bytes.push(byte | (n ? 128 : 0));
  } while (n);
  return Buffer.from(bytes);
}

const scalar = (field, value) => cat(varint(field * 8), varint(value));
const bytes = (field, value) => cat(varint(field * 8 + 2), varint(value.length), value);
const any = value => cat(
  bytes(1, utf8(TYPE)),
  bytes(2, value),
  scalar(31, 27)
);
const adValue = cat(scalar(1, 8), bytes(9, utf8('synthetic advertisement')));
const normalValue = cat(scalar(1, 8), bytes(8, utf8('synthetic normal content')));
const card = (type, value) => cat(
  scalar(1, type),
  bytes(6, cat(bytes(2, any(value)), bytes(77, utf8('keep')))),
  bytes(78, utf8('synthetic unknown'))
);
const relate = cards => bytes(
  2,
  bytes(1, cat(bytes(22, cat(cards.map(item => bytes(1, item)))), bytes(88, utf8('keep'))))
);
const sourceEntry = value => bytes(5, cat(bytes(1, any(value)), bytes(77, utf8('keep'))));
const sourceRoot = entries => bytes(1, cat(entries, bytes(77, utf8('keep'))));

function frame(payload, compression = 0) {
  const data = compression === 1 ? zlib.gzipSync(payload) : payload;
  const header = Buffer.alloc(5);
  header[0] = compression;
  header.writeUInt32BE(data.length, 1);
  return cat(header, data);
}

const trailer = frame(utf8('grpc-status: 0\r\nsynthetic: preserved\r\n'), 128);

function unframe(buffer) {
  const frames = [];
  for (let offset = 0; offset < buffer.length;) {
    assert.ok(buffer.length - offset >= 5);
    const flag = buffer[offset];
    const size = buffer.readUInt32BE(offset + 1);
    const end = offset + 5 + size;
    assert.ok(end <= buffer.length);
    const encoded = buffer.subarray(offset + 5, end);
    frames.push({
      flag,
      raw: buffer.subarray(offset, end),
      payload: flag === 1 ? zlib.gunzipSync(encoded) : encoded
    });
    offset = end;
  }
  return frames;
}

function execute(url, response) {
  const calls = [];
  const context = {
    $request: {url},
    $response: response,
    $done: result => calls.push(result),
    ArrayBuffer,
    Uint8Array,
    DataView,
    TextDecoder,
    TextEncoder,
    console: {log() {}, error() {}, warn() {}}
  };
  vm.runInNewContext(source, context, {timeout: 3000, filename: 'BilibiliAds.js'});
  assert.equal(calls.length, 1, 'callback must run exactly once');
  assert.ok(calls[0] && typeof calls[0] === 'object');
  return calls[0];
}

function invokeBinary(url, data) {
  const bodyBytes = Uint8Array.from(data).buffer;
  const result = execute(url, {bodyBytes, headers: {'content-type': 'application/grpc', 'grpc-encoding': 'gzip'}});
  if (!Object.keys(result).length) return {bytes: data, changed: false};
  assert.deepEqual(Object.keys(result), ['bodyBytes']);
  assert.ok(result.bodyBytes instanceof ArrayBuffer);
  return {bytes: Buffer.from(result.bodyBytes), changed: true};
}

function invokeJSON(url, root) {
  const original = typeof root === 'string' ? root : JSON.stringify(root);
  const result = execute(url, {body: original});
  if (!Object.keys(result).length) return {body: original, value: root, changed: false};
  assert.deepEqual(Object.keys(result), ['body']);
  assert.equal(typeof result.body, 'string');
  return {body: result.body, value: JSON.parse(result.body), changed: true};
}

const clone = value => JSON.parse(JSON.stringify(value));

test('AIRelateAsync removes only typed ad cards and ad payloads, preserving compression and trailer', () => {
  const normal = [card(1, normalValue), card(6, normalValue), card(8, normalValue)];
  const badAnyType = cat(
    bytes(1, utf8('type.googleapis.com/synthetic.Unknown')),
    bytes(2, adValue)
  );
  const type5WithoutAd = cat(scalar(1, 5), bytes(6, cat(bytes(2, badAnyType), bytes(77, utf8('keep')))));
  const payload = cat(
    sourceRoot([sourceEntry(adValue)]),
    relate([normal[0], card(5, adValue), ...normal.slice(1), type5WithoutAd, card(5, adValue)]),
    scalar(88, 4)
  );
  const expected = cat(
    sourceRoot([sourceEntry(cat(scalar(1, 8)))]),
    relate([...normal, type5WithoutAd]),
    scalar(88, 4)
  );
  for (const compression of [0, 1]) {
    const url = APP + '/bilibili.app.viewunite.v1.View/AIRelateAsync?synthetic=1';
    const input = cat(frame(payload, compression), trailer);
    const output = invokeBinary(url, input);
    assert.equal(output.changed, true);
    const frames = unframe(output.bytes);
    assert.equal(frames[0].flag, compression);
    assert.deepEqual(frames[0].payload, expected);
    assert.deepEqual(frames.at(-1).raw, trailer);
    assert.equal(invokeBinary(url, output.bytes).changed, false, 'second run is a no-op');
  }
});

test('AIRelateAsync malformed data fails open and unrelated endpoints are untouched', () => {
  const valid = frame(relate([card(5, adValue)]));
  for (const input of [
    Buffer.from([0, 0, 0]),
    Buffer.from([2, 0, 0, 0, 0]),
    cat(valid, Buffer.from([0, 0]))
  ]) {
    assert.equal(invokeBinary(APP + '/bilibili.app.viewunite.v1.View/AIRelateAsync', input).changed, false);
  }
  for (const url of [
    APP + '/bilibili.app.viewunite.v1.View/AIRelateAsync/child',
    APP + '/bilibili.app.viewunite.v1.View/View',
    GRPC + '/bilibili.main.community.reply.v1.Reply/MainList',
    'https://app.bilibili.com.evil.example/bilibili.app.viewunite.v1.View/AIRelateAsync'
  ]) {
    assert.equal(invokeBinary(url, valid).changed, false);
  }
});

test('pause, end-page and TFInfo exact endpoints return one empty gRPC frame', () => {
  for (const url of [
    APP + '/bilibili.app.viewunite.v1.View/PlayPause',
    APP + '/bilibili.app.viewunite.v1.View/PlayPause?synthetic=1',
    GRPC + '/bilibili.app.viewunite.v1.View/PlayPause',
    APP + '/bilibili.app.viewunite.v1.View/ViewEndPage',
    GRPC + '/bilibili.app.viewunite.v1.View/ViewEndPage',
    GRPC + '/bilibili.app.view.v1.View/TFInfo'
  ]) {
    const output = invokeBinary(url, Buffer.from('synthetic original response'));
    assert.equal(output.changed, true);
    assert.equal(output.bytes.length, 5);
    assert.deepEqual([...output.bytes], [0, 0, 0, 0, 0]);
  }
  for (const url of [
    APP + '/bilibili.app.viewunite.v1.View/PlayPause/child',
    APP + '/bilibili.app.viewunite.v1.View/View',
    'https://api.bilibili.com/bilibili.app.viewunite.v1.View/PlayPause'
  ]) {
    assert.equal(invokeBinary(url, Buffer.from('synthetic')).changed, false);
  }
});

test('feed removes native ad_info, banner_item, inline egg and ad goto cards only', () => {
  const root = {code: 0, message: 'synthetic', data: {config: {keep: true}, items: [
    {id: 1, card_goto: 'inline_av_v2', goto: 'av', ad_info: {is_ad_loc: true, card_index: 1}},
    {id: 2, card_goto: 'ad_inline_eggs', card_type: 'cm_v2', ad_info: {is_ad: true}},
    {id: 3, card_goto: 'ad_av', goto: 'av', ad_info: {}},
    {id: 4, banner_item: {synthetic: true}},
    {id: 5, is_ad: 1},
    {id: 6, card_goto: 'av', goto: 'av', ad_info: {}},
    {id: 7, card_goto: 'av', goto: 'av', title: 'synthetic ordinary video'},
    {id: 8, card_goto: 'live', goto: 'live', title: 'synthetic live'},
    null
  ]}};
  const expected = clone(root);
  expected.data.items = expected.data.items.filter(x => !x || [6, 7, 8].includes(x.id));
  for (const url of [APP + '/x/v2/feed/index?synthetic=1', APP + '/x/v2/feed/index/story']) {
    const output = invokeJSON(url, root);
    assert.equal(output.changed, true);
    assert.deepEqual(output.value, expected);
    assert.equal(invokeJSON(url, output.body).changed, false);
  }
});

test('splash list and cached splash show remove only positively marked ads', () => {
  const listRoot = {code: 0, data: {
    max_time: 10,
    list: [
      {id: 1, is_ad: true, source: 928},
      {id: 2, is_ad_loc: 1, source: 928},
      {id: 3, ad_cb: 'synthetic', cm_mark: 1, source: 928},
      {id: 4, ad_cb: '', cm_mark: 1, source: 928},
      {id: 5, ad_cb: 'synthetic', cm_mark: 0, source: 928},
      {id: 6, source: 935, wallpaper: true}
    ],
    show: [{id: 1}, {id: 6}, {id: 2}, {id: 999}],
    keep_ids: [1, 6, 3, 999]
  }};
  const expectedList = clone(listRoot);
  expectedList.data.list = expectedList.data.list.slice(3);
  expectedList.data.show = expectedList.data.show.filter(x => ![1, 2].includes(x.id));
  expectedList.data.keep_ids = [6, 999];
  const listOutput = invokeJSON(APP + '/x/v2/splash/list?x=1', listRoot);
  assert.equal(listOutput.changed, true);
  assert.deepEqual(listOutput.value, expectedList);
  assert.equal(invokeJSON(APP + '/x/v2/splash/list', listOutput.body).changed, false);

  const allAds = {code: 0, data: {list: [{id: 1, is_ad: true}], show: [{id: 1}], keep_ids: [1, 2]}};
  const emptied = invokeJSON(APP + '/x/v2/splash/list', allAds);
  assert.deepEqual(emptied.value.data, {list: [], show: [], keep_ids: []});

  const showRoot = {code: 0, data: {show: [
    {id: 1, ad_cb: 'synthetic', stime: 1},
    {id: 2, is_ad: true},
    {id: 3, is_ad_loc: 1},
    {id: 4, wallpaper: true}
  ]}};
  const showOutput = invokeJSON(APP + '/x/v2/splash/show', showRoot);
  assert.equal(showOutput.changed, true);
  assert.deepEqual(showOutput.value.data.show, [{id: 4, wallpaper: true}]);
  assert.equal(invokeJSON(APP + '/x/v2/splash/show', showOutput.body).changed, false);
});

test('PGC related cards remove type 2 while preserving all other cards', () => {
  const root = {code: 0, result: {cards: [{type: 2, id: 1}, {type: 1, id: 2}, {type: 3, id: 3}]}};
  const output = invokeJSON('https://api.bilibili.com/pgc/season/app/related/recommend?season_id=1', root);
  assert.equal(output.changed, true);
  assert.deepEqual(output.value.result.cards, [{type: 1, id: 2}, {type: 3, id: 3}]);
});

test('live shopping, room and feed clean only known promotional fields', () => {
  const shopping = {code: 0, data: {
    shopping_card_detail: {a: 1}, bubbles_detail: {b: 2}, recommend_card_detail: {c: 3},
    selected_goods: {d: 4}, h5jump_popup: [1], keep: 'synthetic'
  }};
  const out = invokeJSON('https://api.live.bilibili.com/xlive/e-commerce-interface/v2/ecommerce-user/get_shopping_info?x=1', shopping);
  assert.equal(out.changed, true);
  assert.deepEqual(out.value.data, {
    shopping_card_detail: {}, bubbles_detail: {}, recommend_card_detail: {},
    selected_goods: {}, h5jump_popup: [], keep: 'synthetic'
  });

  const room = {code: 0, data: {
    activity_banner_info: {synthetic: true},
    shopping_info: {is_show: 1, goods: [1]},
    new_tab_info: {outer_list: [{biz_id: 33}, {biz_id: 7}], keep: true},
    keep: 'synthetic'
  }};
  const roomOut = invokeJSON('https://api.live.bilibili.com/xlive/app-room/v1/index/getInfoByRoom?room_id=1', room);
  assert.equal(roomOut.changed, true);
  assert.equal(roomOut.value.data.activity_banner_info, null);
  assert.deepEqual(roomOut.value.data.shopping_info, {is_show: 0});
  assert.deepEqual(roomOut.value.data.new_tab_info.outer_list, [{biz_id: 7}]);
  assert.equal(roomOut.value.data.keep, 'synthetic');

  const liveFeed = {code: 0, data: {card_list: [
    {card_type: 'banner_v1'}, {card_type: 'recommend'}, {keep: true}
  ]}};
  const feedOut = invokeJSON('https://api.live.bilibili.com/xlive/app-interface/v2/index/feed', liveFeed);
  assert.equal(feedOut.changed, true);
  assert.deepEqual(feedOut.value.data.card_list, [{card_type: 'recommend'}, {keep: true}]);
});

test('comments, view and malformed JSON are never modified', () => {
  const comment = {code: 0, data: {replies: [{message: 'synthetic comment'}], cursor: {is_end: true}}};
  for (const url of [
    APP + '/bilibili.main.community.reply.v1.Reply/MainList',
    GRPC + '/bilibili.main.community.reply.v1.Reply/MainList',
    APP + '/bilibili.app.viewunite.v1.View/View',
    APP + '/x/v2/reply/main'
  ]) {
    assert.equal(invokeJSON(url, comment).changed, false);
  }
  for (const root of ['{', 'null', '[]', '{}', {code: 1, data: {list: [{is_ad: true}]}}, {code: 0, data: {list: {is_ad: true}}}]) {
    assert.equal(invokeJSON(APP + '/x/v2/splash/list', root).changed, false);
  }
});
