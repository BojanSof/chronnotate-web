import { useCallback, useRef } from 'react'
import type { EChartsType } from 'echarts'
import type ReactECharts from 'echarts-for-react'

interface ChartStateHook {
  chartRef: React.RefObject<ReactECharts | null>
  getChart: () => EChartsType | null
  timeToPixel: (time: number) => number | null
  pixelToTime: (pixel: number) => number | null
}

export const useChartState = (): ChartStateHook => {
  const chartRef = useRef<ReactECharts | null>(null)

  const getChart = useCallback(() => {
    return chartRef.current?.getEchartsInstance() ?? null
  }, [])

  const timeToPixel = useCallback(
    (time: number) => {
      const chart = getChart()
      if (!chart) {
        return null
      }

      const pixelValue = chart.convertToPixel({ xAxisIndex: 0 }, time)
      return typeof pixelValue === 'number' ? pixelValue : null
    },
    [getChart],
  )

  const pixelToTime = useCallback(
    (pixel: number) => {
      const chart = getChart()
      if (!chart) {
        return null
      }

      const timeValue = chart.convertFromPixel({ xAxisIndex: 0 }, pixel)
      return typeof timeValue === 'number' ? timeValue : null
    },
    [getChart],
  )

  return {
    chartRef,
    getChart,
    timeToPixel,
    pixelToTime,
  }
}
