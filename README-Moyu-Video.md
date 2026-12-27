# 哔哩哔哩·墨鱼视频广告专项（1.1.0-video-test）
2026-12-27

## 资源地址

重写资源（主资源）：

```
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAds-Moyu-Video.snippet
```

仅在主资源无效时，单独测试的分流资源（可随时停用）：

```
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Filter/BilibiliGrpcFallback.list
```

上版墨鱼双规则整合及更早的文件保持原样。用户确认上版评论区已恢复正常，此版优先保留这一行为。原有 JSON 规则与脚本沿用，未重新引入 Belcheck 链接或其过滤脚本。

## 录像与 HAR 发现

- 录像 4 秒：播放器正下方广告横条与下方相关推荐商业卡，均显示京东年终促销。
- 录像 8 秒：暂停后显示倒计时；10 秒：广告弹窗展示红果短剧/漫剧推广。
- 对应 HAR 共 112 条请求；两个广告出现的时间段内有京东、秒针曝光请求，但其响应为空或重定向。未找到京东广告标题、红果广告正文及任何 gRPC 请求/响应。曝光接口是下游统计证据，并非广告配置接口，无据直接认为屏蔽它们可去掉 UI 广告。
- 前一次 HAR（2026-12-26，详见 README-V2.md 匿名统计）确实记录过 AIRelateAsync 与 PlayPause 成功广告响应；grpc.biliapi.net 传输 20 次为 EOF，app.bilibili.com 上 31 次成功。当前 HAR 未记录相应广告响应的新证据，无法离线复现本次具体广告。
- 录像中抓取设置的额外 MITM 主机已有通配符，仍未看到 gRPC：故不能仅靠扩大 MITM 主机名单保证命中。

## 针对性修改

| 接口 | 处理 | 说明 |
| --- | --- | --- |
| app 备用主机 / View/PlayPause | QX 原生 echo-response，成功空帧（5 字节） | 在请求侧阻止暂停广告下发，避开压缩响应改写；实际倒计时是否同时消失需真机验证 |
| app 备用主机 / viewunite.View/View、AIRelateAsync、RelatesFeed | 固定 Biliverse v0.7.5 上游的已知广告处理 | 清理初始/异步 CM 广告栏及相关推荐广告，保留正常推荐；具体结构由上游实现 |
| app 备用主机 / viewunite.View/ViewProgress | 新增原先遗漏的播放器过程素材清理 | 上游还可能隐藏部分非广告播放引导素材 |
| app 备用主机 / view.View/View、RelatesFeed、PlayerRelates、ViewProgress | 旧协议兼容 | 不重写评论或播放地址 |

这里 app 备用主机为 app.bilibili.com、app.biliapi.net、app.biliapi.com，均为上游脚本明确支持的 HTTP/1.1 主机。上游源代码有对应方法；BiliUniverse 是墨鱼历史完整版使用过的 protobuf 依赖，此次固定其后续 Biliverse 版本，仅引用上述视频接口，不启用其完整资源。保留评论、播放地址、弹幕以及上一版界面净化的路径设计；未保存任何个人数据、HAR、录像、请求头或响应正文。

默认不 MITM grpc.biliapi.net。仅当主版未命中并确认广告仍存在时，再启用单独分流规则，精确拒绝 grpc.biliapi.net，尝试让 App 更快转向 HTTP/1.1 app 主机。是否回退取决于 B 站客户端；如果评论、视频播放或 App 初始化变差，应立即停用分流规则。它不是默认配置。

## Quantumult X 使用

1. 备份配置。停用此前的 B 站重写（包括上一版墨鱼整合、V2、Belcheck、独立的墨鱼版本），仅启用此处的主资源。其它 App 资源不变。重写资源解析器关闭。
2. 更新重写，确认 MITM/重写开启且证书受信任；不要覆盖其它 App 的 MITM 主机。抓取时的额外 MITM 通配符可改成只包含 app.bilibili.com、app.biliapi.net、app.biliapi.com，避免分析工具影响评论；勿额外解密 grpc.biliapi.net。
3. 彻底退出 B 站、重新打开，换一两个此前未看过、能够显示广告的视频；检查播放器下方横条、相关推荐、暂停至少 5 秒和评论区。必要时清理 B 站缓存（勿清除登录数据）。
4. 若两个广告仍显示，先确认本版已更新并且没有其它重写冲突。将可选的分流地址加入「分流/分流资源」，解析器关闭，更新并启用。它不是重写资源；只有一个精确域名拒绝规则。若现有分流规则抢先命中该主机，可在现有 [filter_local] 顶部临时放置 `host, grpc.biliapi.net, reject`（两种方式任选其一），不必重复配置。重新连接 QX 隧道、彻底退出 App 并重开，重复上述测试。
5. 若开启分流后出现评论卡顿或播放异常，立即停用可选分流（或移除临时本地条目），重新连接。若主重写本身导致问题，回退至原墨鱼整合版。
6. 若依旧无法去广告，记录新一轮 HTTP Analyzer 抓包及分流命中记录，重点寻找 `app.bilibili.com` / `app.biliapi.net` / `app.biliapi.com` 的 `/bilibili.app.viewunite.v1.View/AIRelateAsync`、`/ViewProgress`、`/PlayPause`、`/View` 和 `/RelatesFeed`，以及拒绝规则是否真的命中。不要把原始 HAR 上传到公共 GitHub。

## 技术参考与局限

- [墨鱼历史完整版](https://github.com/ddgksf2013/Rewrite/blob/bb4cc4d636f6908acc051bfc27dd00fbe624bd0d/AdBlock/BilibiliAds.conf)；[公开镜像及 grpc 屏蔽建议](https://github.com/GN006/QuantumultX/blob/master/bilibili_ddgksf2013.conf)。
- [Biliverse v0.7.5 发布](https://github.com/Biliverse/ADBlock/releases/tag/v0.7.5)、[对应 QX 原生空帧示例](https://github.com/Biliverse/ADBlock/blob/v0.7.5/template/quantumultx.handlebars)、[具体响应处理](https://github.com/Biliverse/ADBlock/blob/v0.7.5/src/process/Response.mjs)。
- [Quantumult X 官方配置示例](https://github.com/crossutility/Quantumult-X/blob/master/sample.conf)。
- 本版资源静态检查、路径匹配、空帧和原版规则一致性可离线验证。当前 HAR 缺少实际广告配置，QX 是否能命中 gRPC、是否回退，以及具体 UI 是否去除仍需用户真机确认。
