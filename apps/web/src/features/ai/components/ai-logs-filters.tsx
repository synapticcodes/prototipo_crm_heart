import { useMemo } from 'react'

import styles from './ai-logs-filters.module.css'

type DateFilterPreset = 'today' | 'week' | 'month' | 'custom'

const PRESETS: { label: string; value: Exclude<DateFilterPreset, 'custom'> }[] = [
  { label: 'Hoje', value: 'today' },
  { label: 'Esta semana', value: 'week' },
  { label: 'Este mês', value: 'month' },
]

type AiLogsFiltersProps = {
  activePreset: DateFilterPreset
  onPresetChange: (value: DateFilterPreset) => void
  customRange: { start?: string | null; end?: string | null }
  onCustomRangeChange: (key: 'start' | 'end', value: string) => void
}

export const AiLogsFilters = ({
  activePreset,
  onPresetChange,
  customRange,
  onCustomRangeChange,
}: AiLogsFiltersProps) => {
  const showCustom = useMemo(() => activePreset === 'custom', [activePreset])

  return (
    <div className={styles.filters}>
      <div className={styles.presets}>
        {PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            className={[styles.presetButton, activePreset === preset.value ? styles.presetButtonActive : ''].join(' ')}
            onClick={() => onPresetChange(preset.value)}
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          className={[styles.presetButton, showCustom ? styles.presetButtonActive : ''].join(' ')}
          onClick={() => onPresetChange('custom')}
        >
          Personalizado
        </button>
      </div>

      {showCustom ? (
        <div className={styles.customDates}>
          <label className={styles.label}>
            Início
            <input
              type="date"
              className={styles.dateInput}
              value={customRange.start ?? ''}
              onChange={(event) => onCustomRangeChange('start', event.target.value)}
            />
          </label>
          <label className={styles.label}>
            Fim
            <input
              type="date"
              className={styles.dateInput}
              value={customRange.end ?? ''}
              onChange={(event) => onCustomRangeChange('end', event.target.value)}
            />
          </label>
        </div>
      ) : null}
    </div>
  )
}
