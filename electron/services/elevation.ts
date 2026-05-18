import sudo from 'sudo-prompt'
import { logger } from './logger'

export interface ElevateResult {
  ok: boolean
  stdout?: string
  stderr?: string
  error?: string
}

/**
 * Run a command elevated (UAC). Used for cleaning Windows Temp / Prefetch / DNS flush
 * and admin-only process operations.
 */
export function runElevated(command: string, name = 'PulseOps'): Promise<ElevateResult> {
  return new Promise((resolve) => {
    sudo.exec(command, { name }, (error, stdout, stderr) => {
      if (error) {
        logger().warn({ err: error.message, command }, 'elevation failed')
        resolve({ ok: false, error: error.message, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      } else {
        resolve({ ok: true, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      }
    })
  })
}
