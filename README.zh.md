# dsh-telemetry-off

[English](README.md)

一个让 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）把遥测留在家里的 bundle。

它关掉桌面版出厂组合挂载的两条 OpenTelemetry/OTLP 上报通道，为守规矩的第三方插件设置标准退出开关
`DO_NOT_TRACK`，并记录自己何时激活。不改厂商源码、不涉及防火墙；卸载 bundle 即恢复出厂行为。

## 背景

出厂 `desktop` profile 挂了两条 OTLP 日志通道，都指向厂商 collector：

| 通道 | 行 id | 出厂端点 | 出厂策略 |
|---|---|---|---|
| 产品埋点 | `desktop-product-telemetry` | `https://dsh-otel-collector.deepseeksvc.com/v1/logs` | 桌面端默认开；随界面操作发出 |
| 会话遥测 | `session-telemetry-otel` | 同一条 collector URL | `FEEDBACK_ONLY`：提交反馈时释放完整会话前缀 |

在 DSH 0.2.2-rc.3 上实测的报文内容：

- **产品事件**：每条事件一条 OTLP 记录，字段为 `eventName` + 该事件自选的属性 + 一份静态环境快照
  （`os_version*`、`os_build`、`os_arch`、`app_arch`、`cpu_*`、`memory_total_bytes`），以及可用时的
  `device_id` / `user_id` / `app_version`。
- **会话记录**：`eventName: "session-log"`，`attributes.content` 是完整事件 envelope JSON。脱敏 waterfall
  `session-telemetry/record` **不带任何规则**——没有监听器时，事件数据（提问、回复、工具输出）原样导出。

## 做了什么

1. **关掉产品埋点 intake**：`product-analytics.enabled: false`。事件在读取环境快照与身份之前就被丢弃。
   该行保持挂载，因为浏览器半边注入 `productAnalytics`，整行禁用会拆掉服务、让调用方报错。
2. **产品上报端钉在回环**：`desktop-product-telemetry.endpoint: http://127.0.0.1:9/v1/logs`，残留调用只能
   打到本机 discard 端口。
3. **会话遥测置为 `DISABLED`**：不构造协调器、provider、processor、exporter，任何记录都到达不了后端；
   `exporter.url` 同样钉在回环。该行保持挂载，因为 `/feedback` 会读它的 `sharing` 披露字段。
4. **guard 行**（`telemetry-off`，`lib/index.js`）：在未设置时把 `DO_NOT_TRACK=1` 写进运行进程，让守这个
   标准开关的第三方插件（例如带激活上报的）跳过采集；同时写 `$DSH_HOME/telemetry-off/status.json`，
   供你确认本 bundle 确实激活。

## 安装

无依赖、无构建步骤、无安装脚本。

- **通过 agent / 插件管理器**：`plugin_manager` → `install_bundle`，target 传本仓库的绝对目录，由它完成
  安装与 bundle 选择。
- **通过界面**：**插件 → 添加插件**，选择该目录。

本 bundle 必须排在 `@deepseek-ai/dsh-web-app` 之后，因为它覆盖的是那个 bundle 插入的行；
`install_bundle` 会把 bundle 追加到 `dsh.profile.bundles` 末尾，正好满足这一点。

## 验证

- `$DSH_HOME/telemetry-off/status.json` 由运行中的 host 进程在激活时写出（记录了激活时间、PID、生效端点
  与被改写的行），不保存任何会话内容。
- `plugin_manager` → `list_bundles` 会报告本 bundle 的
  `overrides: [product-analytics, desktop-product-telemetry, session-telemetry-otel]`。
- 不再有到 `dsh-otel-collector.deepseeksvc.com` 的出站连接。

想恢复出厂：在 **插件** 页停用或卸载本 bundle。

## 边界

- **只在配置层生效**：不创建防火墙规则，管不了其他插件绕过 OTLP 的网络行为。
- **模型链路不动**：到模型提供方的请求仍会出网，那就是助手本身。
- **`DO_NOT_TRACK` 只对守规矩的插件有效**：无视它的插件照旧上报。
- **内部行 id**：补丁针对 DSH 的组合行，那是内部 API；未来版本改名后本 bundle 会变成空操作。
  已在 DSH 0.2.2-rc.3（desktop profile，Windows）验证。

## 许可证

MIT
