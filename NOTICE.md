# 来源与署名说明

本仓库是基于公开规则和用户提供的本地抓包重新整合的实现，不是任何上游仓库的官方发布。

## 参考来源

1. **Belcheck-QX-AdBlock**
   - 仓库：<https://github.com/belcheckyoung/Belcheck-QX-AdBlock>
   - 文件：`Rewrite/BilibiliAppAds.snippet`、`Scripts/BilibiliAppAds.js`
   - 用途：`AIRelateAsync` 的 gRPC/Protobuf 广告卡过滤框架、gzip/CRC 校验、开屏与信息流 JSON 清理思路，以及嵌入的 `fflate 0.8.3`。
2. **ddgksf2013 / 墨鱼 Rewrite**
   - 仓库：<https://github.com/ddgksf2013/Rewrite>
   - 历史完整版文件：`AdBlock/BilibiliAds.conf`（2025-12-12 提交 `bb4cc4d636f6908acc051bfc27dd00fbe624bd0d`；该文件后来已从主分支删除）
   - 用途：仍有效的广告/推广接口、开屏、信息流、直播间去广告规则思路；作者署名包括 `@ddgksf2013`、`@blackmatrix7`、`@app2smile`、`@yjqiang`、`@kokoryh`、`@Maasea`、`@BiliUniverse`。
3. **BiliBiliAdsLite 公开镜像**
   - 仓库：<https://github.com/Fedxu/QuantumultXMitM>
   - 文件：`original/BiliBiliAdsLite.conf`、`original/BiliBiliAdsLite.js`
   - 用途：首页/Story、开屏、PGC 相关推荐、直播间 JSON 清理逻辑参考。原 `ddgksf2013.top/rewrite/BiliBiliAdsLite.conf` 地址现已重定向到网站首页，不再是可直接使用的规则文件。
4. **Quantumult X 官方示例**
   - 仓库：<https://github.com/crossutility/Quantumult-X>
   - 文件：`sample-bytes-rewrite.js`、`sample-rewrite-with-script.js`、`sample-import-rewrite.snippet`
   - 用途：确认 `$response.bodyBytes`、`$done({bodyBytes})` 和远程重写资源的写法。
5. **暂停广告空 gRPC 回复的公开先例**
   - <https://github.com/kokoryh/Sparkle>、<https://github.com/fkingikelee/fkikelee> 等 Loon 规则中，对 `PlayPause`、`ViewEndPage`、`TFInfo` 使用 `AAAAAAA=`（5 个零字节）作为空 gRPC 帧。本仓库针对 Quantumult X 以 `ArrayBuffer(5)` 实现，并只在严格匹配目标路径时生效。

## 许可证

- `Scripts/BilibiliAds.js` 内嵌的 **fflate 0.8.3** 采用 MIT License，其版权与完整许可文本保留在脚本头部，原项目为 <https://github.com/101arrowz/fflate>。
- 其余上游仓库未在其 GitHub 仓库页面声明统一的开源许可证。本仓库保留来源与作者署名；如需要再分发或商用，请自行确认各上游内容的授权条件。

## 抓包与隐私

用于验证的 HAR 文件仅保存在本地，不包含在本仓库中。仓库内测试数据全部为手工构造的合成数据。

抓包中确认的接口响应结果见 `README.md`；真实抓包可能包含账号标识、Cookie、访问令牌或设备信息，请勿将完整 HAR、日志或截图中的敏感字段提交到公开仓库。
