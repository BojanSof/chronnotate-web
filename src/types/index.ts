export interface SensorData {
  index: number
  timestamp: number
  timestampRaw: string
  values: Record<string, number | null>
  row: Record<string, string>
}

export interface LabelCategory {
  id: string
  name: string
  color: string
}

export interface LabelSegment {
  id: string
  labelId: string
  start: number
  end: number
  source: 'user' | 'imported'
}

export interface ParsedCsvData {
  headers: string[]
  xAxisMode: 'index' | 'time'
  timeColumn: string | null
  labelColumn: string | null
  signalColumns: string[]
  sensorData: SensorData[]
  categories: LabelCategory[]
  segments: LabelSegment[]
}
