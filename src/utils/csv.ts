import Papa from 'papaparse'
import type { LabelCategory, LabelSegment, ParsedCsvData, SensorData } from '../types'

const PALETTE = ['#06b6d4', '#fb7185', '#a78bfa', '#34d399', '#f59e0b', '#60a5fa', '#f472b6']

const includesAnyToken = (value: string, tokens: string[]): boolean => {
  const normalized = value.trim().toLowerCase()
  return tokens.some((token) => normalized.includes(token))
}

export const inferLikelyTimeColumn = (headers: string[]): string | null => {
  const strictTokens = ['timestamp', 'time', 'datetime', 'date', 'unix', 'epoch']
  const hit = headers.find((header) => includesAnyToken(header, strictTokens))
  return hit ?? (headers[0] ?? null)
}

export const inferLikelyLabelColumn = (headers: string[]): string | null => {
  const tokens = ['label', 'annotation', 'class', 'target', 'tag']
  return headers.find((header) => includesAnyToken(header, tokens)) ?? null
}

const normalizeHeader = (value: string, index: number): string => {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : `column_${index + 1}`
}

const parseTimestamp = (value: string, index: number): number => {
  const numeric = Number(value)
  if (!Number.isNaN(numeric) && Number.isFinite(numeric)) {
    return numeric
  }

  const parsedDate = Date.parse(value)
  if (!Number.isNaN(parsedDate)) {
    return parsedDate
  }

  return index
}

const parseRows = (text: string): string[][] => {
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: 'greedy',
  })
  return parsed.data.filter(
    (row: string[] | string): row is string[] =>
      Array.isArray(row) && row.some((cell: string) => cell.trim().length > 0),
  )
}

export const detectLikelyHeaderSkipRows = (text: string): number => {
  const rows = parseRows(text)
  if (rows.length === 0) {
    return 0
  }

  const maxScan = Math.min(rows.length, 60)
  let bestIndex = 0
  let bestScore = Number.NEGATIVE_INFINITY

  for (let i = 0; i < maxScan; i += 1) {
    const row = rows[i] ?? []
    const cleaned = row.map((value) => value.trim()).filter((value) => value.length > 0)
    if (cleaned.length < 2) {
      continue
    }

    const alphaCount = cleaned.filter((value) => /[a-zA-Z]/.test(value)).length
    const numericCount = cleaned.filter((value) => Number.isFinite(Number(value))).length
    const uniqueCount = new Set(cleaned.map((value) => value.toLowerCase())).size

    const next = rows[i + 1] ?? []
    const nextNumericCount = next
      .map((value) => value.trim())
      .filter((value) => value.length > 0)
      .filter((value) => Number.isFinite(Number(value))).length

    let score = 0
    score += cleaned.length * 2
    score += alphaCount * 3
    score -= numericCount * 2
    score += uniqueCount
    score += nextNumericCount * 2

    if (score > bestScore) {
      bestScore = score
      bestIndex = i
    }
  }

  return bestIndex
}

export const getHeadersForSkipRows = (text: string, skipRows: number): string[] => {
  const rows = parseRows(text)
  if (rows.length <= skipRows) {
    return []
  }
  const headerRow = rows[skipRows] ?? []
  return headerRow.map((value, index) => normalizeHeader(value, index))
}

const extractSegmentsFromExistingLabels = (
  data: SensorData[],
  labelColumn: string,
  categoriesByName: Map<string, LabelCategory>,
): LabelSegment[] => {
  const segments: LabelSegment[] = []

  let currentLabel = ''
  let currentStart = 0

  data.forEach((point, index) => {
    const label = point.row[labelColumn]?.trim() ?? ''

    if (label !== currentLabel) {
      if (currentLabel.length > 0) {
        const category = categoriesByName.get(currentLabel)
        if (category) {
          const endTime = data[index - 1]?.timestamp ?? point.timestamp
          segments.push({
            id: crypto.randomUUID(),
            labelId: category.id,
            start: currentStart,
            end: endTime,
            source: 'imported',
          })
        }
      }

      currentLabel = label
      currentStart = point.timestamp
    }
  })

  if (currentLabel.length > 0 && data.length > 0) {
    const category = categoriesByName.get(currentLabel)
    if (category) {
      segments.push({
        id: crypto.randomUUID(),
        labelId: category.id,
        start: currentStart,
        end: data[data.length - 1].timestamp,
        source: 'imported',
      })
    }
  }

  return segments.filter((segment) => segment.end >= segment.start)
}

export const parseCsvText = (
  text: string,
  skipRows: number,
  timeColumn: string | null,
  labelColumn: string | null,
  xAxisMode: 'index' | 'time' = 'time',
): ParsedCsvData => {
  const rows = parseRows(text)

  if (rows.length <= skipRows) {
    throw new Error('Skip rows value is larger than available rows.')
  }

  const headerRow = rows[skipRows] ?? []
  const headers = headerRow.map((value: string, index: number) => normalizeHeader(value, index))

  const resolvedTimeColumn =
    xAxisMode === 'index' ? null : (timeColumn ?? inferLikelyTimeColumn(headers) ?? headers[0])
  if (xAxisMode === 'time' && (!resolvedTimeColumn || !headers.includes(resolvedTimeColumn))) {
    throw new Error('Selected time column does not exist in the CSV headers.')
  }

  const dataRows = rows.slice(skipRows + 1)
  const sensorData: SensorData[] = dataRows.map((row: string[], index: number) => {
    const rowMap: Record<string, string> = {}
    headers.forEach((header: string, headerIndex: number) => {
      rowMap[header] = row[headerIndex] ?? ''
    })

    const values: Record<string, number | null> = {}
    headers.forEach((header: string) => {
      if (resolvedTimeColumn && header === resolvedTimeColumn) {
        return
      }
      const rawValue = rowMap[header]
      const numericValue = Number(rawValue)
      values[header] = Number.isFinite(numericValue) ? numericValue : null
    })

    return {
      index,
      timestampRaw: resolvedTimeColumn ? (rowMap[resolvedTimeColumn] ?? String(index)) : String(index),
      timestamp: resolvedTimeColumn ? parseTimestamp(rowMap[resolvedTimeColumn] ?? String(index), index) : index,
      values,
      row: rowMap,
    }
  })

  const signalColumns = headers.filter((header: string) => {
    if ((resolvedTimeColumn && header === resolvedTimeColumn) || header === labelColumn) {
      return false
    }

    let numericCount = 0
    for (const point of sensorData) {
      if (point.values[header] !== null) {
        numericCount += 1
      }
    }

    return numericCount > 0
  })

  const categoryNames = new Set<string>()
  if (labelColumn && headers.includes(labelColumn)) {
    for (const point of sensorData) {
      const value = point.row[labelColumn]?.trim()
      if (value) {
        categoryNames.add(value)
      }
    }
  }

  if (categoryNames.size === 0) {
    categoryNames.add('Default')
  }

  const categories = Array.from(categoryNames).map((name, index) => ({
    id: crypto.randomUUID(),
    name,
    color: PALETTE[index % PALETTE.length],
  }))

  const categoriesByName = new Map(categories.map((category) => [category.name, category]))
  const segments =
    labelColumn && headers.includes(labelColumn)
      ? extractSegmentsFromExistingLabels(sensorData, labelColumn, categoriesByName)
      : []

  return {
    headers,
    xAxisMode,
    timeColumn: resolvedTimeColumn,
    labelColumn,
    signalColumns,
    sensorData,
    categories,
    segments,
  }
}

const resolveRowLabel = (
  timestamp: number,
  sortedSegments: LabelSegment[],
  categoriesById: Map<string, LabelCategory>,
): string => {
  for (const segment of sortedSegments) {
    if (timestamp >= segment.start && timestamp <= segment.end) {
      return categoriesById.get(segment.labelId)?.name ?? ''
    }
  }
  return ''
}

export const buildMergedCsv = (
  data: SensorData[],
  headers: string[],
  labelColumn: string,
  categories: LabelCategory[],
  segments: LabelSegment[],
): string => {
  const categoriesById = new Map(categories.map((category) => [category.id, category]))
  const sortedSegments = [...segments].sort((a, b) => a.start - b.start)
  const outputHeaders = headers.includes(labelColumn) ? headers : [...headers, labelColumn]

  const outputRows = data.map((point) => {
    const row: Record<string, string> = {}
    outputHeaders.forEach((header) => {
      if (header === labelColumn) {
        row[labelColumn] = resolveRowLabel(point.timestamp, sortedSegments, categoriesById)
      } else {
        row[header] = point.row[header] ?? ''
      }
    })
    return row
  })

  return Papa.unparse(outputRows, {
    columns: outputHeaders,
  })
}
