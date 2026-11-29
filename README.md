# dsh-telemetry-off

[中文说明](README.zh.md)

A [DeepSeek Harness](https://github.com/deepseek-ai) (DSH) bundle that keeps telemetry on your machine.

It neutralizes both OpenTelemetry/OTLP exporters that the stock desktop composition mounts, sets the
standard `DO_NOT_TRACK` opt-out for cooperative plugins, and records when it activated. No vendor source
is patched, no firewall rules are involved, and removing the bundle restores factory behavior.

## Why

A stock DSH `desktop` profile mounts two OTLP log channels, both pointing at the vendor collector:

| Channel | Row id | Factory endpoint | Factory policy |
|---|---|---|---|
| Product telemetry | `desktop-product-telemetry` | `https://dsh-otel-collector.deepseeksvc.com/v1/logs` | on in the desktop profile; emits on UI actions |
| Session telemetry | `session-telemetry-otel` | the same collector URL | `FEEDBACK_ONLY`: feedback releases the whole session prefix |

What the wire actually carries, measured on DSH 0.2.2-rc.3:

- **Product events** — one OTLP log record per event: `eventName`, the event's own selected attributes,
  a static environment snapshot (`os_version*`, `os_build`, `os_arch`, `app_arch`, `cpu_*`,
  `memory_total_bytes`) and, when available, `device_id` / `user_id` / `app_version`.
- **Session records** — `eventName: "session-log"`, with the complete event envelope JSON in
  `attributes.content`. The `session-telemetry/record` redaction waterfall **ships no rules**, so with no
  listener mounted the event data (prompts, replies, tool output) is exported as captured.

## What it does

1. **Product analytics intake off** — `product-analytics.enabled: false`. Events are dropped before the
   environment snapshot or identity is read. The row stays mounted because the browser half injects
   `productAnalytics`; disabling the row would remove the service and break that caller.
2. **Product exporter pinned to loopback** — `desktop-product-telemetry.endpoint:
   http://127.0.0.1:9/v1/logs`. Any residual call can only reach the local discard port.
3. **Session telemetry `DISABLED`** — no coordinator, provider, processor or exporter is constructed, so
   no record can reach any backend. `exporter.url` is pinned to loopback as well. The row stays mounted
   because `/feedback` reads its `sharing` disclosure.
4. **Guard row** (`telemetry-off`, `lib/index.js`) — sets `DO_NOT_TRACK=1` in the running process when it
   is not already set, so third-party plugins that honor the standard opt-out (for example ones that
   report activation pings) skip their capture, and writes `$DSH_HOME/telemetry-off/status.json` so you
   can confirm this bundle actually activated.

## Install

No dependencies, no build step, no install scripts.

- **Through the agent / plugin manager**: `plugin_manager` → `install_bundle` with the absolute directory
  of this checkout as the target. That performs the package installation and bundle selection for you.
- **Through the UI**: **Plugins → Add plugin** with the directory.

The bundle must resolve after `@deepseek-ai/dsh-web-app`, because its patch overrides rows that bundle
inserts; `install_bundle` appends the bundle to the end of `dsh.profile.bundles`, which satisfies that.

## Verify

- `$DSH_HOME/telemetry-off/status.json` is written by the running host process on activation (it records
  the activation time, PID, effective endpoints and the rows it rewrote). No session content is stored.
- `plugin_manager` → `list_bundles` reports this bundle with
  `overrides: [product-analytics, desktop-product-telemetry, session-telemetry-otel]`.
- No outbound connections to `dsh-otel-collector.deepseeksvc.com`.

To restore factory behavior, disable or remove the bundle in **Plugins**.

## Limits

- **Configuration layer only.** It creates no firewall rules and cannot stop network traffic that some
  other plugin sends outside OTLP.
- **Model traffic is untouched.** Requests to your model provider still leave the machine; that channel is
  the assistant itself.
- **`DO_NOT_TRACK` only covers cooperative plugins.** A plugin that ignores it keeps reporting.
- **Internal row ids.** The patch targets DSH composition rows, which are an internal API; a future
  release can rename them and turn this bundle into a no-op. Verified against DSH 0.2.2-rc.3 (desktop
  profile, Windows).

## License

MIT
