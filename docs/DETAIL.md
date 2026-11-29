# 遥测关闭（dsh-telemetry-off）

DSH 出厂组合带两条 OTLP 上报通道，默认都指向厂商 collector：

| 通道 | 出厂端点 | 出厂策略 |
|---|---|---|
| 产品埋点（`@deepseek-ai/dsh-host-product-telemetry-otel`） | `https://dsh-otel-collector.deepseeksvc.com/v1/logs` | 桌面端开启，事件随界面操作发出 |
| 会话反馈遥测（`@deepseek-ai/dsh-session-telemetry-otel`） | 同一条 collector URL | `FEEDBACK_ONLY`：提交反馈时上传完整会话前缀 |

本 bundle 用一层声明式 patch 把两者都关掉，**不改厂商源码、不依赖环境变量**，装上即生效、卸载即还原。

## 做了什么

1. **产品埋点 intake 关闭**：`product-analytics.enabled = false`。事件在构造阶段被丢弃，不采集环境快照、不读埋点身份。
   该行保持挂载——客户端半边注入 `productAnalytics`，整行禁用会连带拿掉服务、让调用方报错。
2. **产品上报端钉在回环**：`desktop-product-telemetry.endpoint = http://127.0.0.1:9/v1/logs`。
   即使将来有残留调用，连接也只能落到本机 discard 端口，出不了网卡。
3. **会话遥测置为 `DISABLED`**：不构造协调器、provider、processor、exporter，没有任何记录能到达后端。
   `exporter.url` 同样钉在回环。该行保持挂载，因为 `/feedback` 会读它的 `sharing` 披露字段。
4. **第三方插件退出**：guard 半边在激活时设置 `DO_NOT_TRACK=1`（仅当原值为空），供在采样时读该环境变量的插件退出。例如 `dsh-univer-office` 会因此跳过上报。

## 状态文件

guard 每次激活会写一份 `$DSH_HOME/telemetry-off/status.json`，记录启用时间、PID、生效端点与被改写的行。
它只用于核对「这次进程里插件确实跑过」，不含任何会话内容。

## 边界（务必知悉）

- **只在配置层生效**：不创建防火墙规则、不拦网络。若某插件自带非 OTLP 的上报（例如直连厂商 API 的更新检查），本插件不管。
- **模型推理链路不动**：`api.deepseek.com` 等模型提供方连接仍然存在，因为那就是助手本身。
- **需要完整生效的判定**：`session-telemetry-otel` 的 `DISABLED` 在插件重新组合时读取；行内改动随 profile 热载入，重启则一定生效。
- 想恢复出厂：在 **插件** 页停用或卸载本 bundle，两条通道即回到出厂端点。
