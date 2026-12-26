# 哔哩哔哩墨鱼双规则整合 · 评论优先测试版

版本：1.0.0-test，2026-12-26。用于对照排查 B 站评论区卡顿。

## Quantumult X 资源（只启用这一份）

```text
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAds-Moyu.snippet
```

本版在原仓库中独立添加，不修改先前 v1、v2 主测试版及 v2 评论兼容版。

## 范围

- 依据墨鱼 BiliBiliAdsLite 与 BiliBiliAds 的历史配置和镜像中 JSON 净化功能重新整合，恢复开屏、首页、Story、顶部/底部导航、个人中心推广、搜索广场、PGC 相关推荐、番剧/影视界面、直播带货和明确推广接口的处理。
- **完全剔除 Belcheck、二进制 Protobuf 处理和其他独立外部广告脚本**。脚本只读取 JSON 文本，无 fflate、外部脚本依赖、额外联网请求、评论改写及 gRPC 规则；MITM 仅列出四个明确的域名。
- 旧版墨鱼完整版也包含 gRPC/Protobuf 规则，但本次为了排查评论卡顿，主动暂缓其中 gRPC 视频、动态、搜索结果和弹幕的规则。真实抓包显示，在新版 App 中，视频下方广告容器和暂停弹窗经 gRPC 返回，纯 JSON 版本未覆盖这部分；普通播放页广告和暂停广告可能仍然出现。
- 不修改 VIP/画质权限及青少年状态；导航使用服务器真实 ID 和 URI，适配 HAR 中的新路径 /x/resource/show/tab/v2。首页保留没有广告标记的普通直播和视频。

## HAR 离线回放

之前 HAR 中 `grpc.biliapi.net` 的 20 次请求均出现 gRPC status 2 / EOF，`app.bilibili.com` 上 31 次请求均成功。这说明仍要考虑 HTTPS 解密和 HTTP/2 传输兼容问题。

新脚本全量扫描原 HAR，6 个 JSON 响应发生净化，53 条 gRPC 请求、3 条评论相关请求原样放行。两个首页响应均为 9 → 7 张卡片；两次开屏广告列表均为 37 → 0，导航标签 7 → 5、顶部快捷入口 2 → 1、底部导航 5 → 3。6 项合成数据回归测试全部通过。

```bash
node --test tests/BilibiliAds-Moyu.test.js
```

完整 HAR、响应正文、评论、Cookie、令牌均未上传。离线测试证明没有对评论或其他 gRPC 响应执行脚本改写，无法证明 iPhone 上的 MITM/传输卡顿已经消失。

## 安装和对照测试

1. 备份 QX 配置，在远程重写资源中停用之前所有 B 站规则：墨鱼两份旧链接、Belcheck、原仓库 v1、v2 主版及 v2 兼容版；检查本地重写是否还有 B 站规则。
2. 新增此资源 URL，资源解析器关闭、启用，手动更新。
3. 检查 MITM 主机名：此资源只包含 `app.bilibili.com, api.bilibili.com, api.live.bilibili.com, manga.bilibili.com`。如其他旧资源或本地 hostname 仍含 `grpc.biliapi.net`、`*.biliapi.net` 或更广的匹配项，应停用相应旧 B 站规则，不能覆盖其它 App 的证书或无关域名。
4. 关闭 HTTPS Analyzer 抓取功能作日常对照；从后台彻底退出 B 站，重新打开同一个视频测试评论区。
5. 如果评论恢复，再考虑是否逐个增加墨鱼完整版原有的 gRPC 广告处理，以定位具体触发项。如果评论未恢复，先只停用本资源，保持其它配置和节点一致，重启 B 站，再比较加载时间。再测试 QX 开启但关闭 MITM 的情形（测试期间其它需要 MITM 的重写也暂停生效），由此区分规则与 MITM 问题。

手动配置写法：

```ini
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAds-Moyu.snippet, tag=B站墨鱼整合-评论优先, update-interval=86400, opt-parser=false, enabled=true
```

## 来源与署名

要求的两个原始地址：
- https://ddgksf2013.top/rewrite/BiliBiliAdsLite.conf
- https://ddgksf2013.top/rewrite/BiliBiliAds.conf

本次访问时，网页读取重定向到墨鱼网站首页，用户电脑上的直接 HTTP 请求也超时，未取得当前正文。依据以下已核对、能获取的同一系列历史内容重做 JSON 规则：
- 墨鱼历史完整版：[ddgksf2013/Rewrite](https://github.com/ddgksf2013/Rewrite/blob/bb4cc4d636f6908acc051bfc27dd00fbe624bd0d/AdBlock/BilibiliAds.conf)。
- 同一提交的 [Lite 历史规则](https://github.com/ddgksf2013/Rewrite/blob/bb4cc4d636f6908acc051bfc27dd00fbe624bd0d/AdBlock/BilibiliAdsLite.conf)。
- 墨鱼 Lite 的公开镜像脚本：[Fedxu/QuantumultXMitM](https://github.com/Fedxu/QuantumultXMitM/blob/main/original/BiliBiliAdsLite.js)，仅参考原始界面净化行为，使用独立 JSON 实现。

原作者 @ddgksf2013（墨鱼）及历史规则中的 @blackmatrix7、@app2smile、@yjqiang 等贡献者。没有引入 Belcheck 或其衍生脚本，也未在运行时从任何上述镜像远程下载代码。
