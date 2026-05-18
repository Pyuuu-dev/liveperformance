import { spawn, ChildProcessWithoutNullStreams } from 'child_process'
import fs from 'fs'
import path from 'path'
import type { GpuSample } from '../../types'

const QUERY = [
  'index',
  'name',
  'utilization.gpu',
  'memory.used',
  'memory.total',
  'temperature.gpu',
  'power.draw',
  'fan.speed'
].join(',')

let nvidiaSmiPath: string | null = null
let probeDone = false
let nvidiaAvailable = false
let streamProc: ChildProcessWithoutNullStreams | null = null
let latest: GpuSample[] = []

/**
 * Resolve nvidia-smi.exe path. Prefer:
 *  1. Bundled resources/bin/nvidia-smi.exe
 *  2. System PATH
 */
function resolveNvidiaSmi(getResourcesBin: (n: string) => string): string | null {
  if (nvidiaSmiPath) return nvidiaSmiPath
  const bundled = getResourcesBin('nvidia-smi.exe')
  if (fs.existsSync(bundled)) {
    nvidiaSmiPath = bundled
    return bundled
  }
  // Fall back: rely on PATH (driver-installed nvidia-smi)
  const driverDefault = path.join(
    process.env['ProgramFiles'] ?? 'C:\\Program Files',
    'NVIDIA Corporation\\NVSMI\\nvidia-smi.exe'
  )
  if (fs.existsSync(driverDefault)) {
    nvidiaSmiPath = driverDefault
    return driverDefault
  }
  // Last attempt: just 'nvidia-smi' (in PATH)
  nvidiaSmiPath = 'nvidia-smi'
  return nvidiaSmiPath
}

export async function probeNvidia(getResourcesBin: (n: string) => string): Promise<boolean> {
  if (probeDone) return nvidiaAvailable
  probeDone = true
  const exe = resolveNvidiaSmi(getResourcesBin)
  if (!exe) return false

  return new Promise((resolve) => {
    const p = spawn(exe, ['-L'], { windowsHide: true })
    let resolved = false
    const timer = setTimeout(() => {
      if (resolved) return
      resolved = true
      p.kill()
      nvidiaAvailable = false
      resolve(false)
    }, 1500)
    p.on('exit', (code) => {
      if (resolved) return
      resolved = true
      clearTimeout(timer)
      nvidiaAvailable = code === 0
      resolve(nvidiaAvailable)
    })
    p.on('error', () => {
      if (resolved) return
      resolved = true
      clearTimeout(timer)
      nvidiaAvailable = false
      resolve(false)
    })
  })
}

/**
 * Start a long-lived nvidia-smi loop (-lms 1000) so we don't pay spawn cost every tick.
 * Output is parsed as CSV streamed line-by-line.
 */
export function startNvidiaStream(getResourcesBin: (n: string) => string): void {
  if (streamProc) return
  const exe = resolveNvidiaSmi(getResourcesBin)
  if (!exe) return
  streamProc = spawn(
    exe,
    ['--query-gpu=' + QUERY, '--format=csv,noheader,nounits', '-lms', '1000'],
    { windowsHide: true }
  ) as ChildProcessWithoutNullStreams

  let buffer = ''
  streamProc.stdout.on('data', (chunk: Buffer) => {
    buffer += chunk.toString()
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    const samples: GpuSample[] = []
    for (const raw of lines) {
      const line = raw.trim()
      if (!line) continue
      const parts = line.split(',').map((s) => s.trim())
      if (parts.length < 6) continue
      const [idx, name, util, memUsed, memTotal, temp, power, fan] = parts
      samples.push({
        index: parseInt(idx, 10) || 0,
        vendor: 'nvidia',
        name,
        utilization: parseFloat(util) || 0,
        memoryUsed: parseFloat(memUsed) * 1024 * 1024,
        memoryTotal: parseFloat(memTotal) * 1024 * 1024,
        temperature: parseFloat(temp) || null,
        powerDraw: parseFloat(power) || null,
        fanSpeed: parseFloat(fan) || null
      })
    }
    if (samples.length > 0) latest = samples
  })

  streamProc.on('exit', () => {
    streamProc = null
  })
  streamProc.on('error', () => {
    streamProc = null
  })
}

export function readNvidiaLatest(): GpuSample[] {
  return latest
}

export function stopNvidiaStream(): void {
  if (streamProc) {
    streamProc.kill()
    streamProc = null
  }
}
