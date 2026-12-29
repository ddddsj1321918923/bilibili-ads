# B站助手 1.2.0

2026-12-29 · Quantumult X 测试版

## 安装

在 QX 的重写资源里单独添加这一条，关闭资源解析器。启用重写和已配好的 MITM，停用旧版 B 站重写和其它重复的 B 站规则，保留它们以便回退。更新资源时检查三个 JS 文件的下载结果。

```text
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BiliAssistant.snippet
```

完全退出 B 站并重新打开，进入 **我的 → 更多服务 → B站助手**。一般在「设置」旁边。若 App 仍在使用缓存或调整了「我的」布局，可以在同一台 iPhone 的 Safari 输入下方地址。此路径由本机 QX 直接响应，只有命中重写时才提供设置页。

```text
https://app.bilibili.com/qx-bili-assistant/
```

可以先切换一个首页频道并保存，再打开设置页确认已保存。导航和开屏相关改动可能需要从后台关闭 App 后重开。点击「恢复默认」后还要点「保存修改」。关闭重写不会删除已保存的设置。

## 两种广告怎么测

1. 在助手里点「查看命中 → 清空记录」。彻底退出 B 站，重新打开一个此前没看过的视频，观察播放器下方、相关推荐，暂停至少 5 秒等待弹窗。打开评论验证首屏和翻页。
2. 回到助手点「查看命中 → 刷新记录」。看「视频详情」「异步推荐」「暂停广告」的主机、次数、最后结果。只记最新一次结果，命中不代表界面一定已经改变。
3. 如果仍有广告，尤其「异步推荐」或「暂停广告」没有命中，再把下面这条单独加到 **QX 分流资源**。保留原策略 REJECT，关闭解析器并更新。此处沿用已有的可选分流，和重写分别管理。

```text
https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Filter/BilibiliGrpcFallback.list
```

4. 确认分流没有被更早的直连或代理规则覆盖，重新连接 QX、重开 App，清空记录并换新视频测试。它只拒绝 grpc.biliapi.net，尝试让客户端转到可重写的 app 主机。该域名也可能承载评论及其他请求。若评论变慢、播放有异常，立即停用这条分流，重连 QX 并重开 B 站。
5. 若「异步推荐」已有命中且横条仍在，可以临时打开「视频播放 → 清空异步推荐内容」并保存。此项默认关闭，会同时丢弃该响应中的正常推荐和分页。若没有改善就关闭。若「暂停广告」显示「已返回空帧」但仍有倒计时或弹窗，记录各自是否出现。其他接口、预取和缓存都可能影响结果。
6. 需要继续排查时，提供两次测试的命中记录截图和 B 站、QX 版本即可。请勿把原始 HAR、Cookie 或令牌提交到公开仓库。

## 面板与处理范围

- 31 个开关分为首页与搜索、导航栏、视频播放、我的、番剧与直播、通用。显示选项只能保留服务端本次返回的项目。保留「我的」入口和设置入口。上版的精简菜单及导航为默认值，补充新版收藏、设置与客服 ID。
- 脚本按接口分别记录最近处理结果、主机、时间和次数。可在「通用」关闭，记录留在 QX 的本地偏好里。没有采集账号、视频标题、搜索词、Cookie 或完整 URL。面板只接受指定选项的布尔值，不提供通用 QX 键值读写功能。
- 沿用上一版五条固定空 JSON 规则，包含默认搜索词、番剧推广卡、活动素材、会员广告上报与漫画活动。暂停广告固定返回单条空 gRPC 消息，改为本机脚本生成并记录命中。所有静态拦截均可随资源停用。
- 保持上一版 MITM 域名范围，不匹配评论、弹幕和播放地址。独立处理 View、AIRelateAsync、RelatesFeed、ViewProgress、旧协议与 JSON 详情接口。按已知 CM 字段和推广卡类型清理，压缩数据先校验长度和 CRC，修改后输出未压缩的 gRPC 消息，保留正常尾帧。无法识别的格式和上游错误放行。推广卡过滤也会影响游戏和课程卡，播放引导净化可能隐藏部分正常提示。
- 新版独立实现视频处理，免去旧版下载远程发布包的依赖。没有引入 Belcheck。上一个版本的文件和分流路径原样保留。需要回退时停用本版和可选分流，重新启用 [原重写](https://raw.githubusercontent.com/ddddsj1321918923/bilibili-ads/main/Rewrite/BilibiliAds-Moyu-Video.snippet)。

## 验证和参考

运行 `node --test tests/BiliAssistant.test.js`。九组离线测试覆盖模拟 QX、菜单入口去重、配置 API、面板事件、JSON 响应、压缩二进制、错误放行、暂停空响应及评论排除。没有对应本版的真实设备抓包，浏览器本地预览未连接成功。iOS 内嵌页面显示、客户端接口命中与实际过滤仍需实机验证。

界面交互参考用户提供的微博助手截图，独立设计。提供的微博配置链接在本次读取时跳转至作者主页。接口实现参考 [Biliverse 的个人页结构](https://github.com/Biliverse/Enhanced/blob/main/src/class/Mine.mjs)、[视频页处理](https://github.com/Biliverse/ADBlock/blob/v0.7.5/src/process/Response.mjs)、[QX 官方说明](https://github.com/crossutility/Quantumult-X/blob/master/sample.conf) 与本仓库此前的匿名抓包结论。JSON 净化沿用本仓库 [墨鱼整合版](README-Moyu.md)。视频脚本内嵌 [tiny-inflate](https://github.com/foliojs/tiny-inflate/tree/f4999b9c77263a97eb3a6942be247ece85a3d457) 的有界解压改编，MIT 许可与版权声明保留在脚本中。
