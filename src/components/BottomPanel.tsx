import { memo, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../store/useAppStore'

export const BottomPanel = memo(function BottomPanel() {
  const {
    labelCategories,
    activeCategoryId,
    setActiveCategory,
    addCategory,
    renameCategory,
    updateCategoryColor,
    removeCategory,
    labelSegments,
    labelMode,
    sensorData,
    xRange,
  } = useAppStore(useShallow((state) => ({
    labelCategories: state.labelCategories,
    activeCategoryId: state.activeCategoryId,
    setActiveCategory: state.setActiveCategory,
    addCategory: state.addCategory,
    renameCategory: state.renameCategory,
    updateCategoryColor: state.updateCategoryColor,
    removeCategory: state.removeCategory,
    labelSegments: state.labelSegments,
    labelMode: state.labelMode,
    sensorData: state.sensorData,
    xRange: state.xRange,
  })))

  const [newCategoryName, setNewCategoryName] = useState('')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editingCategoryName, setEditingCategoryName] = useState('')

  const segmentsByCategory = useMemo(() => {
    const counts = new Map<string, number>()
    for (const segment of labelSegments) {
      counts.set(segment.labelId, (counts.get(segment.labelId) ?? 0) + 1)
    }
    return counts
  }, [labelSegments])

  const domain = useMemo<[number, number] | null>(() => {
    const first = sensorData[0]?.timestamp
    const last = sensorData[sensorData.length - 1]?.timestamp
    if (first === undefined || last === undefined) {
      return null
    }
    return [first, last]
  }, [sensorData])

  return (
    <section className="flex h-full min-h-0 flex-col border-t border-border bg-slate-950/85">
      <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs">
        <span className="font-semibold uppercase tracking-wide text-slate-300">Labels</span>
        <span className={`${labelMode ? 'text-cyan-300' : 'text-slate-500'}`}>Mode: {labelMode ? 'Label' : 'Navigate'}</span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[360px_1fr] gap-3 overflow-hidden p-3">
        <div className="min-h-0 overflow-y-auto rounded border border-border bg-slate-900/50 p-2">
          <div className="mb-2 flex gap-2">
            <input
              value={newCategoryName}
              onChange={(event) => setNewCategoryName(event.target.value)}
              placeholder="New class"
              className="flex-1 rounded border border-border bg-slate-950 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                addCategory(newCategoryName)
                setNewCategoryName('')
              }}
              className="rounded bg-cyan-500 px-2 py-1 text-xs font-semibold text-slate-950"
            >
              + Add
            </button>
          </div>

          {labelCategories.map((category) => {
            const active = category.id === activeCategoryId

            return (
              <div
                key={category.id}
                className={`mb-1 flex items-center justify-between rounded border px-2 py-1 text-xs ${
                  active ? 'border-cyan-400 bg-cyan-500/10 text-cyan-200' : 'border-border text-slate-300'
                }`}
              >
                <button type="button" onClick={() => setActiveCategory(category.id)} className="flex min-w-0 items-center gap-2">
                  <span className="h-3 w-3 rounded" style={{ backgroundColor: category.color }} />
                  {editingCategoryId === category.id ? (
                    <input
                      value={editingCategoryName}
                      onChange={(event) => setEditingCategoryName(event.target.value)}
                      onBlur={() => {
                        renameCategory(category.id, editingCategoryName)
                        setEditingCategoryId(null)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          renameCategory(category.id, editingCategoryName)
                          setEditingCategoryId(null)
                        }
                        if (event.key === 'Escape') {
                          setEditingCategoryId(null)
                        }
                      }}
                      autoFocus
                      className="w-28 rounded border border-border bg-slate-950 px-1 py-0.5 text-xs text-slate-100"
                    />
                  ) : (
                    <span className="truncate">{category.name}</span>
                  )}
                  <span className="text-[10px] text-slate-500">{segmentsByCategory.get(category.id) ?? 0}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategoryId(category.id)
                      setEditingCategoryName(category.name)
                    }}
                    className="text-[11px] text-slate-300 hover:text-slate-100"
                  >
                    Rename
                  </button>
                  <input
                    type="color"
                    aria-label={`Label color ${category.name}`}
                    value={category.color}
                    onChange={(event) => updateCategoryColor(category.id, event.target.value)}
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <button
                    type="button"
                    onClick={() => removeCategory(category.id)}
                    className="text-[11px] text-rose-300 hover:text-rose-200"
                  >
                    Remove
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <div className="grid min-h-0 grid-rows-[110px_1fr] gap-2">
          <div className="relative overflow-hidden rounded border border-border bg-slate-900/40 p-2">
            <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-400">Timeline</div>
            <div className="relative h-10 rounded bg-slate-950/70">
              {domain && xRange ? (
                <div
                  className="absolute bottom-0 top-0 rounded border border-cyan-400/50 bg-cyan-500/10"
                  style={{
                    left: `${((xRange[0] - domain[0]) / (domain[1] - domain[0] || 1)) * 100}%`,
                    width: `${((xRange[1] - xRange[0]) / (domain[1] - domain[0] || 1)) * 100}%`,
                  }}
                />
              ) : null}
              {domain
                ? labelSegments.map((segment) => (
                    <div
                      key={segment.id}
                      className="absolute bottom-1 top-1 rounded"
                      style={{
                        left: `${((segment.start - domain[0]) / (domain[1] - domain[0] || 1)) * 100}%`,
                        width: `${Math.max(
                          ((segment.end - segment.start) / (domain[1] - domain[0] || 1)) * 100,
                          0.3,
                        )}%`,
                        backgroundColor:
                          `${labelCategories.find((category) => category.id === segment.labelId)?.color ?? '#64748b'}99`,
                      }}
                    />
                  ))
                : null}
            </div>
          </div>

          <div className="min-h-0 overflow-y-auto rounded border border-border bg-slate-900/30 p-2">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-slate-400">
                <th className="px-2 py-1 text-left">Label</th>
                <th className="px-2 py-1 text-left">Start</th>
                <th className="px-2 py-1 text-left">End</th>
                <th className="px-2 py-1 text-left">Duration</th>
              </tr>
            </thead>
            <tbody>
              {labelSegments.map((segment) => {
                const label = labelCategories.find((category) => category.id === segment.labelId)
                return (
                  <tr key={segment.id} className="border-b border-slate-800/80 text-slate-300">
                    <td className="px-2 py-1">{label?.name ?? 'Unknown'}</td>
                    <td className="px-2 py-1 font-mono">{segment.start.toFixed(3)}</td>
                    <td className="px-2 py-1 font-mono">{segment.end.toFixed(3)}</td>
                    <td className="px-2 py-1 font-mono">{(segment.end - segment.start).toFixed(3)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </section>
  )
})
