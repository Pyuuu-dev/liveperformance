import { useEffect } from 'react'
import { useMonitorStore } from '../store/monitor'

/**
 * Subscribe to monitor:tick stream while mounted. Auto-unsubscribe on unmount.
 */
export function useMonitorStream(categories: ('fast' | 'slow')[]): void {
  const pushFast = useMonitorStore((s) => s.pushFast)
  const pushSlow = useMonitorStore((s) => s.pushSlow)
  const setReady = useMonitorStore((s) => s.setReady)
  const setFatal = useMonitorStore((s) => s.setFatal)

  useEffect(() => {
    let mounted = true
    let offTick: (() => void) | null = null
    let offErr: (() => void) | null = null

    void window.pulseops.monitor.start(categories)

    offTick = window.pulseops.monitor.onTick((tick) => {
      if (!mounted) return
      if (tick.kind === 'fast') pushFast(tick.payload)
      else pushSlow(tick.payload)
      setReady(true)
    })

    offErr = window.pulseops.monitor.onError((err) => {
      console.warn('[monitor]', err)
    })

    const fatalHandler = (_e: Event, msg: any) => {
      setFatal(msg?.message ?? 'Monitoring engine offline')
    }
    // listen on monitor:fatal indirectly is handled in main; we just pick up via onError
    return () => {
      mounted = false
      offTick?.()
      offErr?.()
      void window.pulseops.monitor.stop(categories)
    }
  }, [categories.join('|'), pushFast, pushSlow, setReady, setFatal])
}
