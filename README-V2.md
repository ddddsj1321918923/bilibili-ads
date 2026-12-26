# 哔哩哔哩 Quantumult X 去广告整合 v2（测试版）

日期：2026-12-26。版本：2.0.0-beta.1。旧版 `Rewrite/BilibiliAds.snippet` 和 `Scripts/BilibiliAds.js` 原样保留。

## 资源地址（两者只启用一个）

**主测试版：**

```text
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAdsV2.snippet
```

**评论兼容诊断版：**

```text
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAdsV2-Compat.snippet
```

诊断版只对 `app.bilibili.com` 等 JSON 主机启用 MITM，不把 `grpc.biliapi.net` 纳入此资源的 MITM，也不对它写重写规则。若此域名有其他 MITM 规则，仍需单独停用或移除对应主机。诊断版的目标是隔离评论问题；如果客户端直接通过 grpc 主机成功取到广告，部分播放页广告可能重新出现。日常优先测试主版。

## 这次针对真实 HAR 的变化

抓包文件仅在本地分析，仓库中只有合成测试样本、匿名统计结果，未保存或上传 HAR、Cookie、令牌、用户评论或完整响应。

| 场景 | 真实响应离线回放 |
|---|---|
| 视频详情页异步广告（AIRelateAsync 成功响应） | gRPC 压缩帧 31,504 → 20,106 B；顶层广告容器 1 → 0，相关卡片 12 → 11，其余 11 张原始卡片字节一致 |
| 旧版遗漏的初始视频详情（View）及后续相关推荐（RelatesFeed） | 仅清理已识别的广告字段/卡片，保留评论 Tab、分页及未知字段；本次两份 View 响应没有相关广告字段，原样放行；RelatesFeed 无样本 |
| 暂停广告（PlayPause 成功响应） | 7,402 → 5 B，即一条空 gRPC 消息；必须存在实际广告 Any 与广告 payload 才处理。同接口的 EOF 响应保持不变 |
| 评论接口（Reply/MainList） | 7,668 B，未改写；HTTP 200，grpc-status 0，解压后的 Protobuf 含正常评论 |
| 导航（/x/resource/show/tab/v2） | 顶部标签 7 → 5、顶部快捷入口 2 → 1、底部导航 5 → 3；使用服务端当前真实 ID 和 URI（不伪造导航项） |
| 首页、开屏 | 两个首页响应成功过滤标记广告，三个开屏列表/展示响应清理成功 |

抓包中 `grpc.biliapi.net` 的 20 次 gRPC 请求全部为 `grpc-status: 2 / EOF`，HTTP 状态码却是 200；而 `app.bilibili.com` 上 31 次 gRPC 请求全部为 `grpc-status: 0`。这支持把问题分为两层：广告脚本精确匹配与过滤，以及 QX HTTPS 解密/传输兼容。抓包不能单独证明 Belcheck 脚本导致评论失败。

旧版对 PlayPause 等路径直接返回五字节空帧，连 EOF 响应也会尝试覆盖。新版先检查 HTTP/gRPC 状态、有效帧、压缩校验和广告证据，然后再改写。畸形、未知或失败响应原样放行。AIRelateAsync 只对明确属于广告的顶层 CM 容器及带广告 payload 的类型 5 卡片处理；混合容器仅删除确认的广告条目。所有评论路径都明确排除，不使用通配评论路径。

## 界面净化

恢复墨鱼风格的顶部导航、底部导航、首页消息入口、个人页推广区、搜索广场、番剧/影视 Tab、直播间推广处理，并继续清理开屏和首页推荐。实际抓包的 `/tab/v2` 也纳入匹配。动态与搜索结果仅在 app 主机调用固定的 Biliverse ADBlock v0.7.5 发布脚本（不叠加完整上游资源）。未加入伪造 VIP/会员身份、画质权限、青少年模式或普通弹幕处理，防止无关功能退化；会员区促销卡片可隐藏，真实账号会员状态不改变。个人中心、动态、搜索、番剧等未在本次 HAR 覆盖的接口仍需设备端确认。

## Quantumult X 安装测试步骤

1. 先备份当前 QX 配置。进入重写远程资源列表，停用旧整合版、墨鱼 Lite、墨鱼完整版、Belcheck 及其他 B 站专用重写。本地重写若存在重复 B 站规则，也要暂停。保留其它 App 的资源。
2. 新增重写远程资源，将上面的主测试版 URL 粘贴进去。名称建议“B站去广告 V2 测试”，启用，资源解析器关闭（`opt-parser=false`）。也可手动加入 `[rewrite_remote]`：

```ini
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAdsV2.snippet, tag=B站去广告-V2测试, update-interval=86400, opt-parser=false, enabled=true
```

3. 更新资源并确认无语法/下载错误。打开重写与 MITM 总开关；已完成 HTTPS 抓取的证书通常无需重新安装。注意不要覆盖其他 App 的 MITM 域名。
4. 从后台彻底退出 B 站后再重新启动。验证首页导航与个人中心、视频下方两种广告、暂停广告、评论区及继续播放。必要时清理 B 站缓存。
5. 若评论仍在加载：暂时停用主测试版，换成兼容诊断版；确认其他启用资源、本地 `hostname` 和通配表达式没有仍解密 `grpc.biliapi.net`（不要删除无关域名）。完全退出 B 站后重新打开并复测。如果评论在诊断版恢复而主版失败，优先调查 MITM/HTTP2 兼容，不宜用伪造评论回复的方式解决。如果诊断版出现广告，这是 grpc 未解密的预期取舍。
6. 回退：停用两个 v2 版本，重新启用先前备份的资源。原版资源未变。

建议在 QX 的 HTTP Analyzer 使用相同操作重新抓取两组（主版与兼容版），核对 PlayPause、AIRelateAsync、Reply/MainList 和 SubjectDescription 的主机、gRPC 状态及有无脚本命中。脚本日志仅输出规则类别、状态和改写前后字节数，不输出 URL、账号或回包。不要把完整 HAR 提交到公共仓库。

## 回归测试

```bash
node --test tests/BilibiliAdsV2.test.js
```

测试均为不涉及个人数据的合成样本。离线验证 7 项通过，包括 gzip/CRC、顶层广告容器删除、混合容器保留、评论 Tab 按字节保留、暂停广告与错误回复放行、导航新版路径、资源规则不重复匹配及评论排除。真实 HAR 只在本地运行。

## 来源与限制

- Belcheck：<https://github.com/belcheckyoung/Belcheck-QX-AdBlock>。沿用现有仓库已纳入的二进制过滤方案及 fflate MIT 许可证；详见原 NOTICE.md。
- 墨鱼历史资源：<https://github.com/ddgksf2013/Rewrite/blob/bb4cc4d636f6908acc051bfc27dd00fbe624bd0d/AdBlock/BilibiliAds.conf> 及同一提交的 Lite，以及公开镜像 <https://github.com/Fedxu/QuantumultXMitM>。两个 ddgksf2013.top 旧路径在本次检索中都重定向到网站首页；恢复的是已核对的历史/镜像界面净化逻辑，而非声称复制了不可获取的最新地址内容。
- Biliverse ADBlock（Apache-2.0）：<https://github.com/Biliverse/ADBlock/releases/tag/v0.7.5>，动态和搜索结果使用其固定发布脚本；该脚本的真机运行仍需测试。参考其公开的 View/AIRelate/RelatesFeed 判定方案。
- 公开 protobuf 定义：<https://protodoc.io/SK-415/bilireq/bilibili.app.viewunite.v1>；Quantumult X 二进制 API：<https://github.com/crossutility/Quantumult-X/blob/master/sample-bytes-rewrite.js>。

离线回放是脚本功能验证，实际 QX 的 HTTPS 解密、gRPC 传输、脚本资源下载、客户端缓存和 UI 渲染必须在 iPhone 上确认。本版本不声称已在设备上修复所有广告和评论问题。
