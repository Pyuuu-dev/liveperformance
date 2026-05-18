import pino from 'pino'
import path from 'path'
import fs from 'fs'
import { getLogDir } from './paths'

let instance: pino.Logger | null = null

export function logger(): pino.Logger {
  if (instance) return instance
  const logDir = getLogDir()
  const file = path.join(logDir, `pulseops-${new Date().toISOString().slice(0, 10)}.log`)
  // Rotate by truncating if larger than 5 MB
  try {
    const stat = fs.statSync(file)
    if (stat.size > 5 * 1024 * 1024) fs.truncateSync(file, 0)
  } catch {
    // file does not exist, ignore
  }

  const stream = fs.createWriteStream(file, { flags: 'a' })
  instance = pino(
    {
      level: process.env.PULSEOPS_LOG_LEVEL ?? 'info',
      base: { app: 'pulseops' },
      timestamp: pino.stdTimeFunctions.isoTime
    },
    stream
  )
  return instance
}
