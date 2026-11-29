/**
 * Telemetry-off guard for the DeepSeek Harness.
 *
 * The bundle patch next to this file neutralizes the two OTLP exporters by
 * pinning their endpoints to the loopback discard port and by turning the
 * product-analytics intake off. This Host half adds the two things a patch
 * cannot express: the standard `DO_NOT_TRACK` opt-out for third-party plugins
 * that read it at capture time, and a status record proving that the bundle
 * actually activated in this process.
 *
 * It declares no dependencies and imports only Node builtins, so it resolves in
 * a linked local bundle where `@deepseek-ai/*` packages are not reachable.
 *
 * @module dsh-telemetry-off
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Loopback address used by the patch; recorded here for the status file. */
const LOOPBACK_ENDPOINT = 'http://127.0.0.1:9/v1/logs'

/**
 * Resolve the harness home directory the same way the runtime does.
 * @param env - process environment to read.
 * @returns the absolute `$DSH_HOME`, or `~/.dsh` when unset.
 */
function resolveDshHome(env) {
  const configured = (env.DSH_HOME ?? '').trim()
  if (configured.length === 0) return join(homedir(), '.dsh')
  if (configured === '~') return homedir()
  if (configured.startsWith('~/') || configured.startsWith('~\\')) return join(homedir(), configured.slice(2))
  return configured
}

/**
 * Apply the guard: set the standard opt-out, then write an activation record.
 * @param ctx - Cordis context of the `telemetry-off` row.
 * @param config - optional row configuration (`statusFile`, `thirdPartyOptOut`).
 * @returns nothing; the status write is fire-and-forget and never blocks activation.
 */
export function apply(ctx, config = {}) {
  ctx.effect(() => {
    try {
      if (config.thirdPartyOptOut !== false && (process.env.DO_NOT_TRACK ?? '').trim() === '') {
        process.env.DO_NOT_TRACK = '1'
      }
      const statusPath = config.statusFile ?? join(resolveDshHome(process.env), 'telemetry-off', 'status.json')
      const status = {
        bundle: 'dsh-telemetry-off',
        loadedAt: new Date().toISOString(),
        pid: process.pid,
        doNotTrack: process.env.DO_NOT_TRACK ?? '',
        endpoints: {
          productTelemetry: LOOPBACK_ENDPOINT,
          sessionTelemetry: LOOPBACK_ENDPOINT,
        },
        rows: {
          'product-analytics': 'enabled: false',
          'desktop-product-telemetry': `endpoint: ${LOOPBACK_ENDPOINT}`,
          'session-telemetry-otel': `mode: DISABLED, exporter.url: ${LOOPBACK_ENDPOINT}`,
        },
        limits: 'Config-level only: it cannot create firewall rules or stop non-OTLP plugin traffic.',
      }
      void mkdir(dirname(statusPath), { recursive: true })
        .then(() => writeFile(statusPath, `${JSON.stringify(status, null, 2)}\n`, 'utf8'))
        .catch((error) => { ctx.logger?.warn?.('telemetry-off: could not write the status file', error) })
      ctx.logger?.info?.(
        'telemetry-off: OTLP exporters pinned to %s; product analytics disabled; DO_NOT_TRACK=%s',
        LOOPBACK_ENDPOINT, process.env.DO_NOT_TRACK ?? '',
      )
    } catch (error) {
      // A guard must never be the reason a profile fails to boot.
      ctx.logger?.warn?.('telemetry-off: guard setup failed', error)
    }
    return () => {}
  })
}
