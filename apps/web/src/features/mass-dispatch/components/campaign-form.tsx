import { Fragment, useMemo, useState } from 'react'

import type { CampaignPayload, CampaignStep } from '@/features/mass-dispatch/types'
import { type InstanceSummary } from '@/features/mass-dispatch/hooks/use-mass-dispatch'
import {
  DEAL_STATUSES,
  DEAL_VARIABLES,
  DEFAULT_SAMPLE_CONTEXT,
  LEAD_STATUSES,
  LEAD_VARIABLES,
} from '@/features/mass-dispatch/constants'
import { buildPreviewMessage, createBlankStep, normalizePhone, parseCsvContent } from '@/features/mass-dispatch/utils'

import styles from './campaign-form.module.css'

type CampaignFormProps = {
  instances: InstanceSummary[]
  onSubmit: (payload: CampaignPayload) => Promise<void>
  isSubmitting?: boolean
}

type AudienceType = CampaignPayload['audienceType']

type Errors = Partial<Record<'campaignName' | 'instances' | 'targets' | 'funnel', string>>

const sortSteps = (steps: CampaignStep[]) => [...steps].sort((a, b) => a.order - b.order)

export const CampaignForm = ({ instances, onSubmit, isSubmitting = false }: CampaignFormProps) => {
  const initialStep = useMemo(() => createBlankStep(0), [])
  const [campaignName, setCampaignName] = useState('')
  const [audienceType, setAudienceType] = useState<AudienceType>('lead')
  const [leadStatuses, setLeadStatuses] = useState<string[]>(['lead_novo'])
  const [dealStatuses, setDealStatuses] = useState<string[]>(['negocio_novo'])
  const [startDate, setStartDate] = useState<string | null>(null)
  const [endDate, setEndDate] = useState<string | null>(null)
  const [manualTargets, setManualTargets] = useState<string>('')
  const [csvTargets, setCsvTargets] = useState<string[]>([])
  const [csvFileName, setCsvFileName] = useState<string>('')
  const [selectedInstances, setSelectedInstances] = useState<string[]>([])
  const [scheduleAt, setScheduleAt] = useState<string | null>(null)
  const [steps, setSteps] = useState<CampaignStep[]>([initialStep])
  const [activeStepId, setActiveStepId] = useState<string>(initialStep.id)
  const [errors, setErrors] = useState<Errors>({})
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const activeStep = steps.find((step) => step.id === activeStepId) ?? steps[0]

  const manualList = useMemo(() => {
    return manualTargets
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean)
      .map(normalizePhone)
  }, [manualTargets])

  const previewSample = useMemo(() => {
    if (audienceType === 'deal') return DEFAULT_SAMPLE_CONTEXT.deal
    if (audienceType === 'lead') return DEFAULT_SAMPLE_CONTEXT.lead
    return { ...DEFAULT_SAMPLE_CONTEXT.lead, ...DEFAULT_SAMPLE_CONTEXT.deal }
  }, [audienceType])

  const handleToggleLeadStatus = (value: string) => {
    setLeadStatuses((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]))
  }

  const handleToggleDealStatus = (value: string) => {
    setDealStatuses((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]))
  }

  const handleInstanceChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const values = Array.from(event.target.selectedOptions).map((option) => option.value)
    setSelectedInstances(values)
  }

  const handleAddStep = () => {
    setSteps((prev) => {
      const next = [...prev, createBlankStep(prev.length)]
      setActiveStepId(next[next.length - 1]!.id)
      return next
    })
  }

  const handleRemoveStep = (id: string) => {
    setSteps((prev) => {
      const filtered = prev.filter((step) => step.id !== id)
      const normalized = filtered.map((step, index) => ({ ...step, order: index }))
      setActiveStepId(normalized[0]?.id ?? '')
      return normalized
    })
  }

  const handleStepChange = <K extends keyof CampaignStep>(id: string, key: K, value: CampaignStep[K]) => {
    setSteps((prev) => prev.map((step) => (step.id === id ? { ...step, [key]: value } : step)))
  }

  const moveStep = (id: string, direction: -1 | 1) => {
    setSteps((prev) => {
      const sorted = sortSteps(prev)
      const index = sorted.findIndex((step) => step.id === id)
      if (index === -1) return prev
      const target = index + direction
      if (target < 0 || target >= sorted.length) return prev
      const swap = [...sorted]
      ;[swap[index], swap[target]] = [swap[target]!, swap[index]!]
      return swap.map((step, idx) => ({ ...step, order: idx }))
    })
  }

  const handleVariableInsert = (token: string) => {
    setSteps((prev) =>
      prev.map((step) =>
        step.id === activeStep?.id ? { ...step, content: `${step.content}${step.content ? ' ' : ''}${token}` } : step,
      ),
    )
  }

  const handleCsvSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) {
      setCsvTargets([])
      setCsvFileName('')
      return
    }

    try {
      const values = await parseCsvContent(file)
      setCsvTargets(values.map(normalizePhone))
      setCsvFileName(file.name)
      setErrorMessage(null)
    } catch (error) {
      console.error('Failed to parse CSV', error)
      setCsvFileName('')
      setCsvTargets([])
      setErrorMessage('Não foi possível ler o arquivo CSV. Verifique o formato e tente novamente.')
    }
  }

  const validateForm = () => {
    const nextErrors: Errors = {}

    if (!campaignName.trim()) {
      nextErrors.campaignName = 'Informe um nome para a campanha.'
    }

    if (!selectedInstances.length) {
      nextErrors.instances = 'Selecione ao menos uma instância para envio.'
    }

    if (audienceType === 'lead' && !leadStatuses.length) {
      nextErrors.targets = 'Escolha ao menos um status de lead.'
    }

    if (audienceType === 'deal' && !dealStatuses.length) {
      nextErrors.targets = 'Escolha ao menos um status de negócio.'
    }

    if (audienceType === 'manual' && !manualList.length) {
      nextErrors.targets = 'Informe ao menos um telefone na lista manual.'
    }

    if (audienceType === 'csv' && !csvTargets.length) {
      nextErrors.targets = 'Envie um arquivo CSV com os contatos que deseja utilizar.'
    }

    const hasContent = steps.some((step) => step.content.trim().length > 0)
    if (!hasContent) {
      nextErrors.funnel = 'Adicione pelo menos uma etapa com conteúdo.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSuccessMessage(null)
    setErrorMessage(null)

    if (!validateForm()) {
      return
    }

    const payload: CampaignPayload = {
      campaignName: campaignName.trim(),
      audienceType,
      leadStatuses,
      dealStatuses,
      startDate,
      endDate,
      manualTargets: manualList,
      csvTargets,
      instances: selectedInstances,
      funnel: sortSteps(steps),
      scheduleAt,
    }

    try {
      await onSubmit(payload)
      setSuccessMessage('Campanha registrada com sucesso. Acompanhe o status na lista ao lado.')
      setCampaignName('')
      setManualTargets('')
      setCsvTargets([])
      setCsvFileName('')
      const blank = createBlankStep(0)
      setSteps([blank])
      setActiveStepId(blank.id)
    } catch (error) {
      setErrorMessage((error as Error).message)
    }
  }

  const previewText = activeStep?.type === 'text' ? buildPreviewMessage(activeStep.content, previewSample) : activeStep?.content ?? ''

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <section className={styles.section}>
        <header className={styles.sectionHeader}>
          <h2>Identificação da campanha</h2>
          <p>Nomeie a jornada e selecione as instâncias conectadas que farão o disparo.</p>
        </header>
        <label className={styles.field}>
          <span>Nome da campanha</span>
          <input
            type="text"
            value={campaignName}
            onChange={(event) => setCampaignName(event.target.value)}
            placeholder="Fluxo pós evento"
          />
          {errors.campaignName ? <span className={styles.error}>{errors.campaignName}</span> : null}
        </label>

        <label className={styles.field}>
          <span>Instâncias</span>
          <select multiple value={selectedInstances} onChange={handleInstanceChange}>
            {instances.map((instance) => (
              <option key={instance.id} value={instance.id}>
                {instance.nome} {instance.status ? `(${instance.status})` : ''}
              </option>
            ))}
          </select>
          <span className={styles.helper}>Use CTRL/CMD para selecionar mais de uma instância.</span>
          {errors.instances ? <span className={styles.error}>{errors.instances}</span> : null}
        </label>
      </section>

      <section className={styles.section}>
        <header className={styles.sectionHeader}>
          <h2 segment="true">Segmentação</h2>
          <p>Escolha o público alvo e defina os filtros de status, período ou listas externas.</p>
        </header>

        <div className={styles.radioGroup}>
          {([
            { value: 'lead', label: 'Leads (status + período)' },
            { value: 'deal', label: 'Negócios (status + período)' },
            { value: 'csv', label: 'Lista CSV' },
            { value: 'manual', label: 'Inserção manual' },
          ] as { value: AudienceType; label: string }[]).map((option) => (
            <label key={option.value} className={styles.radioOption}>
              <input
                type="radio"
                value={option.value}
                checked={audienceType === option.value}
                onChange={() => setAudienceType(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>

        {audienceType === 'lead' ? (
          <Fragment>
            <div className={styles.checkboxGrid}>
              {LEAD_STATUSES.map((status) => (
                <label key={status.value}>
                  <input
                    type="checkbox"
                    checked={leadStatuses.includes(status.value)}
                    onChange={() => handleToggleLeadStatus(status.value)}
                  />
                  <span>{status.label}</span>
                </label>
              ))}
            </div>
            <div className={styles.datesRow}>
              <label>
                <span>Período inicial</span>
                <input
                  type="date"
                  value={startDate ?? ''}
                  onChange={(event) => setStartDate(event.target.value || null)}
                />
              </label>
              <label>
                <span>Período final</span>
                <input
                  type="date"
                  value={endDate ?? ''}
                  onChange={(event) => setEndDate(event.target.value || null)}
                />
              </label>
            </div>
          </Fragment>
        ) : null}

        {audienceType === 'deal' ? (
          <Fragment>
            <div className={styles.checkboxGrid}>
              {DEAL_STATUSES.map((status) => (
                <label key={status.value}>
                  <input
                    type="checkbox"
                    checked={dealStatuses.includes(status.value)}
                    onChange={() => handleToggleDealStatus(status.value)}
                  />
                  <span>{status.label}</span>
                </label>
              ))}
            </div>
            <div className={styles.datesRow}>
              <label>
                <span>Período inicial</span>
                <input
                  type="date"
                  value={startDate ?? ''}
                  onChange={(event) => setStartDate(event.target.value || null)}
                />
              </label>
              <label>
                <span>Período final</span>
                <input
                  type="date"
                  value={endDate ?? ''}
                  onChange={(event) => setEndDate(event.target.value || null)}
                />
              </label>
            </div>
          </Fragment>
        ) : null}

        {audienceType === 'manual' ? (
          <label className={styles.field}>
            <span>Telefones (um por linha, DDI+DDD+Número)</span>
            <textarea
              rows={4}
              value={manualTargets}
              onChange={(event) => setManualTargets(event.target.value)}
              placeholder={'+55 11999999999\n+55 21988888888'}
            />
            <span className={styles.helper}>{manualList.length} contatos prontos.</span>
          </label>
        ) : null}

        {audienceType === 'csv' ? (
          <div className={styles.uploadField}>
            <label>
              <span>Arquivo CSV</span>
              <input type="file" accept=".csv,text/csv" onChange={handleCsvSelection} />
            </label>
            {csvFileName ? <p className={styles.helper}>{csvFileName} — {csvTargets.length} contatos</p> : null}
          </div>
        ) : null}

        {errors.targets ? <span className={styles.error}>{errors.targets}</span> : null}
      </section>

      <section className={styles.section}>
        <header className={styles.sectionHeader}>
          <h2>Funil de mensagens</h2>
          <p>Defina a ordem das mensagens, o tipo de mídia e o intervalo entre cada etapa.</p>
        </header>

        <div className={styles.stepsList}>
          {sortSteps(steps).map((step, index) => (
            <article
              key={step.id}
              className={step.id === activeStep?.id ? styles.stepCardActive : styles.stepCard}
              onClick={() => setActiveStepId(step.id)}
            >
              <header className={styles.stepHeader}>
                <h3>Etapa {index + 1}</h3>
                <div className={styles.stepHeaderActions}>
                  <button type="button" onClick={() => moveStep(step.id, -1)} disabled={index === 0}>
                    ↑
                  </button>
                  <button type="button" onClick={() => moveStep(step.id, 1)} disabled={index === steps.length - 1}>
                    ↓
                  </button>
                  <button type="button" onClick={() => handleRemoveStep(step.id)} disabled={steps.length === 1}>
                    Remover
                  </button>
                </div>
              </header>

              <label className={styles.fieldInline}>
                <span>Tipo</span>
                <select
                  value={step.type}
                  onChange={(event) => handleStepChange(step.id, 'type', event.target.value as CampaignStep['type'])}
                >
                  <option value="text">Texto</option>
                  <option value="audio">Áudio (URL)</option>
                  <option value="image">Imagem (URL)</option>
                </select>
              </label>

              <label className={styles.fieldInline}>
                <span>Delay (minutos)</span>
                <input
                  type="number"
                  min={0}
                  value={step.delayMinutes}
                  onChange={(event) => handleStepChange(step.id, 'delayMinutes', Number(event.target.value))}
                />
              </label>

              <label className={styles.field}>
                <span>Conteúdo</span>
                {step.type === 'text' ? (
                  <textarea
                    rows={4}
                    value={step.content}
                    onChange={(event) => handleStepChange(step.id, 'content', event.target.value)}
                    placeholder="Olá {{lead_first_name}}, tudo bem?"
                  />
                ) : (
                  <input
                    type="text"
                    value={step.content}
                    onChange={(event) => handleStepChange(step.id, 'content', event.target.value)}
                    placeholder={step.type === 'audio' ? 'https://...' : 'https://...'}
                  />
                )}
              </label>
            </article>
          ))}
        </div>

        <div className={styles.stepActions}>
          <button type="button" onClick={handleAddStep} className={styles.outlineButton}>
            Adicionar etapa
          </button>
        </div>

        {errors.funnel ? <span className={styles.error}>{errors.funnel}</span> : null}
      </section>

      <section className={styles.section}>
        <header className={styles.sectionHeader}>
          <h2>Variáveis e pré-visualização</h2>
          <p>
            Utilize as variáveis disponíveis para personalizar as mensagens. Clique para inserir na etapa selecionada e
            acompanhe a visualização.
          </p>
        </header>

        <div className={styles.variablesGrid}>
          <div>
            <h4>Variáveis de lead</h4>
            <ul>
              {LEAD_VARIABLES.map((item) => (
                <li key={item.token}>
                  <button type="button" onClick={() => handleVariableInsert(item.token)}>
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Variáveis de negócio</h4>
            <ul>
              {DEAL_VARIABLES.map((item) => (
                <li key={item.token}>
                  <button type="button" onClick={() => handleVariableInsert(item.token)}>
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.previewBox}>
            <h4>Pré-visualização da etapa selecionada</h4>
            {activeStep ? (
              <div>
                <p className={styles.previewMeta}>
                  Tipo: <strong>{activeStep.type}</strong> | Delay: <strong>{activeStep.delayMinutes} min</strong>
                </p>
                <pre className={styles.previewContent}>{previewText || 'Nenhum conteúdo definido.'}</pre>
              </div>
            ) : (
              <p>Nenhuma etapa selecionada.</p>
            )}
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <header className={styles.sectionHeader}>
          <h2>Agendamento</h2>
          <p>Agende a data e hora do primeiro passo ou deixe em branco para enviar imediatamente após salvar.</p>
        </header>
        <label className={styles.field}>
          <span>Agendar para</span>
          <input
            type="datetime-local"
            value={scheduleAt ?? ''}
            onChange={(event) => setScheduleAt(event.target.value || null)}
          />
          <span className={styles.helper}>Respeita o fuso configurado no navegador.</span>
        </label>
      </section>

      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      {successMessage ? <p className={styles.success}>{successMessage}</p> : null}

      <footer className={styles.footer}>
        <button type="submit" className={styles.primaryButton} disabled={isSubmitting}>
          {isSubmitting ? 'Enviando...' : 'Agendar disparo'}
        </button>
      </footer>
    </form>
  )
}
