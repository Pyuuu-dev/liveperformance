import si from 'systeminformation'
import type { NetworkSample } from '../../types'

export async function collectNetwork(): Promise<NetworkSample[]> {
  try {
    const stats = await si.networkStats()
    return stats.map((s) => ({
      iface: s.iface,
      rxSec: Math.max(0, s.rx_sec ?? 0),
      txSec: Math.max(0, s.tx_sec ?? 0),
      rxTotal: s.rx_bytes,
      txTotal: s.tx_bytes
    }))
  } catch {
    return []
  }
}
