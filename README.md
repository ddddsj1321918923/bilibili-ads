# 哔哩哔哩 Quantumult X 去广告整合版

面向 iOS Quantumult X 的轻量整合资源，合并了 Belcheck、墨鱼（ddgksf2013）Lite 与完整版中仍然适用的广告清理逻辑，并针对 2026-12-24 的真实抓包补上暂停弹窗广告处理。

## 直接使用的资源地址

```text
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAds.snippet
```

这个地址应当返回纯文本规则文件。若在浏览器里看到 GitHub 页面或其它 HTML，说明地址已失效或被重定向，不要把它当规则导入。

## 这一版处理什么

| 场景 | 处理方式 | 本次抓包验证 |
| --- | --- | --- |
| 视频下方相关推荐里的广告卡 | 解析 `View/AIRelateAsync` 的 gRPC/Protobuf，只删除类型为 5、且 `Any` 明确是 `bilibili.ad.v1.SourceContentDto` 并带广告 payload 的卡片；同时去掉顶层同类型广告 payload，保留控制数据、普通卡片、字段顺序、压缩标记和 trailer | 对应原始响应 `31,504 → 20,225` 字节；删除 1 张游戏广告卡，普通推荐全部保留；二次处理不再变化 |
| 播放页暂停弹窗广告 | 对 `View/PlayPause`、`View/ViewEndPage`、`View/TFInfo` 返回一个空的 gRPC 消息帧（5 个零字节，Base64 为 `AAAAAAA=`） | 实际 `PlayPause` 响应含完整暂停广告；处理后 `7,402 → 5` 字节 |
| 首页信息流广告 | 删除带 `ad_info`、`banner_item`、`is_ad` 或广告 `card_goto` 的条目；不再只识别 `ad_av`，可处理 `inline_av_v2` 原生广告与 `ad_inline_eggs` | 两个首页响应各 `9 → 7` 条，普通视频和直播条目保留 |
| 开屏广告 | 清理 `splash/list` 中有明确广告标记的条目及其 `show`、`keep_ids` 残留；清理 `splash/show` 中有 `ad_cb` 或广告标记的已缓存展示项 | `splash/list` 清除 37 条广告并清空 `show`、`keep_ids`；`splash/show` 清除 1 条缓存广告 |
| 番剧/影视相关推荐 | 删除 `pgc/season/app/related/recommend` 中 `type == 2` 的卡片 | 来自上游规则；本次 HAR 未出现该接口 |
| 直播间商品、带货与轮播 | 清理 `get_shopping_info`、`getInfoByRoom`、直播间首页 `feed` 的已知推广字段 | 来自 Lite 规则；本次 HAR 未出现这些接口 |
| 其他明确推广接口 | 对 `pgc/season/player/cards`、`pgc/season/player/ogv/cards`、`pgc/activity/deliver/material/receive`、`x/vip/ads/material/report` 返回空字典 | 来自完整版规则；本次 HAR 未出现这些接口 |

### 评论加载失败的处理

抓包中 `bilibili.main.community.reply.v1.Reply/MainList` 返回了 HTTP 200、`grpc-status: 0`，并且响应内确实有正常评论数据。整合资源**没有包含任何匹配 `Reply/MainList`、`View/View`、弹幕 `DM/DmView`/`DM/DmSegMobile` 的规则**，因此不会主动改写或拦截评论接口。

之前同时启用多个旧资源时，旧脚本之间存在同接口重写冲突，且旧完整版会改写 `View/View`、弹幕和搜索接口，容易造成界面异常。这一版只保留窄范围的广告接口。请在导入时停用旧的 B 站资源，不要叠加启用。

## 合并来源与取舍

- [Belcheck-QX-AdBlock](https://github.com/belcheckyoung/Belcheck-QX-AdBlock)：保留其 `AIRelateAsync` 的二进制安全过滤、gzip/CRC 校验、开屏与信息流 JSON 清理框架；修正其首页规则漏掉 `inline_av_v2`、`ad_inline_eggs` 等原生广告的问题，并补上 `splash/show` 缓存开屏处理。
- [墨鱼 Rewrite 完整版（2025-12-12 历史版本）](https://github.com/ddgksf2013/Rewrite/blob/bb4cc4d636f6908acc051bfc27dd00fbe624bd0d/AdBlock/BilibiliAds.conf)：保留明确广告/推广接口的拦截规则，以及直播间、开屏、信息流思路；不再引用其中已经失效的旧脚本和旧 BiliUniverse proto 脚本。
- [墨鱼 Lite 规则镜像](https://github.com/Fedxu/QuantumultXMitM)：保留首页/Story、开屏、番剧相关推荐、直播间的 JSON 清理逻辑；去掉修改“我的”页面、顶部 Tab、青少年模式、伪装大会员/1080P 等与去广告无关、且更容易随版本变化而出错的改动。
- 新增暂停广告处理：抓包显示暂停广告不在首页或相关推荐接口，而在 `View/PlayPause` 的 gRPC `SourceContentDto` 中；因此单独将该接口替换为空 gRPC 回复。`ViewEndPage`、`TFInfo` 使用公开规则中相同的空回复做法。

## 文件结构

```text
Rewrite/BilibiliAds.snippet   Quantumult X 远程重写资源（15 条规则）
Scripts/BilibiliAds.js        响应脚本：gRPC Protobuf、暂停空回复及各 JSON 清理
tests/BilibiliAds.test.js     仅含合成数据的 Node.js 测试
NOTICE.md                     上游署名与说明
```

## 在 Quantumult X 中安装

不同 QX 版本的按钮名称可能略有差异；以下同时给出界面操作和可手动粘贴的配置写法。

### 1. 备份并停用旧资源

1. 打开 Quantumult X，先导出一份当前配置文件作为备份（例如存到“文件”App）。
2. 进入“重写”相关的远程资源列表，停用或删除以下旧资源及其它 B 站去广告脚本：
   - `ddgksf2013.top/rewrite/BiliBiliAdsLite.conf`
   - `ddgksf2013.top/rewrite/BiliBiliAds.conf`
   - `raw.githubusercontent.com/belcheckyoung/Belcheck-QX-AdBlock/.../BilibiliAppAds.snippet`
   - 任何旧版 `/Scripts/BilibiliAds.js`、`bilibili_json.js`、`BiliBili.min.js`、`response.bundle.js` 的 B 站规则
3. 如果个人配置的 `[rewrite_local]` 里手动写过 B 站评论、`AIRelateAsync` 或 `PlayPause` 的旧规则，也请删除，避免同一请求被多个脚本重复改写。
4. 保存配置。不要保留旧、新两套 B 站资源同时启用。

### 2. 添加新的远程重写资源

在 QX 的远程重写/重写资源管理中选择新增，粘贴：

```text
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAds.snippet
```

名称可填“哔哩哔哩去广告整合版”，启用它，资源更新间隔可用 `86400` 秒。

如果你直接编辑配置文件，在 `[rewrite_remote]` 段加入一行：

```ini
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAds.snippet, tag=哔哩哔哩去广告整合版, update-interval=86400, opt-parser=false, enabled=true
```

不要对这一个 URL 开启“资源解析器”改写；规则和脚本已写成 QX 可识别的原始格式。

### 3. 确认 MITM 与证书

1. 打开 QX 的“重写”总开关与“MITM/解密 HTTPS 流量”开关。
2. 确认 QX 的证书已安装并在“关于本机 → 证书信任设置”中信任；如果之前已经正常用过 HTTPS 抓包可跳过重新安装。
3. 确认 MITM 主机名包含以下四个域名（远程资源的 `hostname` 行通常会自动加入；若你的配置需要手动维护 `[mitm]`，把缺少的追加进去，不要覆盖原有主机名）：

```ini
hostname = app.bilibili.com, grpc.biliapi.net, api.bilibili.com, api.live.bilibili.com
```

### 4. 更新资源并重新启动 B 站

1. 在 QX 中更新远程重写资源，确认拉取成功且没有语法报错。
2. 保存配置，断开再重连一次 QX（或切换一次节点），让规则和 MITM 配置生效。
3. 从多任务界面上滑**完全退出**哔哩哔哩，再重新打开。
4. 如果首页推荐或开屏仍出现旧图，属于客户端缓存，可在 B 站“我的 → 设置 → 清理缓存”清理，或等待缓存过期。

## 导入后的验收

1. 打开一个普通视频，展开评论：应能正常显示评论，而不是一直“正在努力加载…”。
2. 向下滚动相关推荐：视频下方的“广告”推荐卡应消失，普通视频推荐仍在。
3. 播放视频后暂停：不应再出现暂停广告弹窗；视频可正常继续播放。
4. 可回到 QX 的 HTTP 抓取里核对：
   - 暂停请求 URL 路径以 `bilibili.app.viewunite.v1.View/PlayPause` 结尾，响应体只有 5 个零字节时说明命中。
   - 相关推荐请求 `bilibili.app.viewunite.v1.View/AIRelateAsync` 不再含广告卡。
   - 评论请求 `bilibili.main.community.reply.v1.Reply/MainList` 没有被本资源脚本改写。

## 常见问题与回退

### 评论仍加载失败

1. 确认旧远程资源和旧本地规则已经停用；只留这个整合资源。
2. 临时关闭这个整合资源，重连 QX、完全退出 B 站后再开评论，做对照测试。
3. 若关闭后仍失败，则问题不在本资源，重点检查 QX 当前节点、DNS、iOS 网络权限或 B 站客户端本身；可换直连/其它节点复现。

### 暂停广告或相关推荐广告仍存在

1. 检查 MITM 总开关、HTTPS 解密和上述四个主机名。
2. 在 QX 中确认远程资源“已启用”且已更新到最新版本。
3. 重新开启 HTTP 抓取复现问题，确认请求是否被规则命中；如果接口路径或 Protobuf 字段已变化，用新的 HAR 抓包再补充规则。

### 回退

停用或删除“哔哩哔哩去广告整合版”远程资源，保存并重连 QX，再恢复之前备份的配置或重新启用旧资源。本资源没有修改订阅节点、分流策略或客户端证书。

## 本地测试

脚本不依赖第三方 npm 包。Node.js 20+ 可运行：

```bash
node --test tests/BilibiliAds.test.js
```

测试覆盖：

- `AIRelateAsync` 的广告卡删除、未知卡片保留、gzip 两种压缩标记、trailer 保留、异常输入原样放行与幂等；
- 暂停/结束页/TFInfo 的空 gRPC 帧；
- 首页原生广告与 `banner_item`；
- 开屏列表、缓存开屏展示项；
- PGC 相关推荐、直播推广字段；
- 评论和 `View/View` 不被修改。

本次真实抓包只用于本地验证，未提交账号、Cookie、访问令牌或完整 HAR 到仓库。
