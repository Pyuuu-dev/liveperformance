import React from 'react'
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  YAxis,
  XAxis,
  Tooltip,
  CartesianGrid
} from 'recharts'

interface SparklineProps {
  data: Array<{ t: number; v: number }>
  color?: string
  yMax?: number
  height?: number
}

export const Sparkline = React.memo(function Sparkline({
  data,
  color = '#4CC2FF',
  yMax = 100,
  height = 120
}: SparklineProps): JSX.Element {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={`grad-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.55} />
            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" vertical={false} />
        <XAxis dataKey="t" hide />
        <YAxis domain={[0, yMax]} hide />
        <Tooltip
          contentStyle={{
            background: 'rgb(var(--surface))',
            border: '1px solid rgb(var(--border))',
            borderRadius: 8,
            fontSize: 12
          }}
          formatter={(v: any) => [`${Number(v).toFixed(1)}`, '']}
          labelFormatter={() => ''}
        />
        <Area
          type="monotone"
          dataKey="v"
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#grad-${color})`}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
})
