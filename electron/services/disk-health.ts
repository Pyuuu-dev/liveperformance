import { spawn } from 'child_process'
import path from 'path'
import fs from 'fs'
import { app } from 'electron'
import { logger } from './logger'

export interface DiskHealth {
  device: string
  model: string
  serial: string | null
  protocol: string
  capacityBytes: number | null
  status: 'PASSED' | 'FAILED' | 'UNKNOWN'
  temperature: number | null
  powerOnHours: number | null
  reallocatedSectors: number | null
  pendingSectors: number | null
  uncorrectableErrors: number | null
  warnings: string[]
  raw: any
}

function smartctlPath(): string {
  const isDev = !app.isPackaged
  const base = isDev
    ? path.join(process.cwd(), 'resources', 'bin')
    : path.join(process.resourcesPath, 'bin')
  return path.join(base, 'smartctl.exe')
}

function spawnSmartctl(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const exe = smartctlPath()
    if (!fs.existsSync(exe)) {
      reject(new Error('smartctl.exe tidak ditemukan di resources/bin/'))
      return
    }
    const p = spawn(exe, args, { windowsHide: true })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      p.kill()
      reject(new Error('smartctl timeout'))
    }, 8000)
    p.stdout.on('data', (d) => (stdout += d.toString()))
    p.stderr.on('data', (d) => (stderr += d.toString()))
    p.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    p.on('exit', (code) => {
      clearTimeout(timer)
      // smartctl uses bitfield exit codes; codes 0/2/4 are non-fatal "warnings"
      // Reject only when stdout is empty AND code suggests outright failure.
      if (!stdout && code !== 0 && code !== 2 && code !== 4) {
        reject(new Error(stderr || `smartctl exit ${code}`))
        return
      }
      resolve(stdout)
    })
  })
}

async function listDevices(): Promise<string[]> {
  try {
    const out = await spawnSmartctl(['--scan', '--json'])
    const data = JSON.parse(out)
    return (data.devices ?? []).map((d: any) => d.name as string).filter(Boolean)
  } catch (err) {
    logger().debug({ err: (err as Error).message }, 'smartctl --scan failed')
    return []
  }
}

function attr(attrs: any[] | undefined, id: number): number | null {
  if (!Array.isArray(attrs)) return null
  const a = attrs.find((x) => x.id === id)
  if (!a) return null
  // Try raw.value first; fall back to value
  const raw = a.raw?.value ?? a.value
  return typeof raw === 'number' ? raw : null
}

export async function readAllDisksHealth(): Promise<DiskHealth[]> {
  const devices = await listDevices()
  if (devices.length === 0) return []

  const results: DiskHealth[] = []
  for (const dev of devices) {
    try {
      const out = await spawnSmartctl(['-a', '--json', dev])
      const j = JSON.parse(out)

      const overall = j.smart_status?.passed
      const status: DiskHealth['status'] =
        overall === true ? 'PASSED' : overall === false ? 'FAILED' : 'UNKNOWN'

      const temp = j.temperature?.current ?? null
      const power = j.power_on_time?.hours ?? null

      // ATA / SATA SMART attributes
      const reallocated = attr(j.ata_smart_attributes?.table, 5)
      const pending = attr(j.ata_smart_attributes?.table, 197)
      const uncorr = attr(j.ata_smart_attributes?.table, 198)

      const warnings: string[] = []
      if (status === 'FAILED') warnings.push('SMART overall: FAILED')
      if (typeof reallocated === 'number' && reallocated > 0) warnings.push(`Reallocated sectors: ${reallocated}`)
      if (typeof pending === 'number' && pending > 0) warnings.push(`Pending sectors: ${pending}`)
      if (typeof uncorr === 'number' && uncorr > 0) warnings.push(`Uncorrectable errors: ${uncorr}`)
      if (typeof temp === 'number' && temp >= 60) warnings.push(`Suhu tinggi: ${temp}°C`)

      results.push({
        device: dev,
        model: j.model_name ?? j.scsi_model_name ?? 'Unknown',
        serial: j.serial_number ?? null,
        protocol: j.device?.protocol ?? 'unknown',
        capacityBytes: j.user_capacity?.bytes ?? null,
        status,
        temperature: temp,
        powerOnHours: power,
        reallocatedSectors: reallocated,
        pendingSectors: pending,
        uncorrectableErrors: uncorr,
        warnings,
        raw: undefined // omit raw to keep payload small
      })
    } catch (err) {
      logger().debug({ err: (err as Error).message, dev }, 'smartctl -a failed')
    }
  }
  return results
}

export function isSmartctlAvailable(): boolean {
  return fs.existsSync(smartctlPath())
}
