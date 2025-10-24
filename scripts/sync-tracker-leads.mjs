import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.2'

const TRACKER_URL = 'https://nnidakjxxhdxajgfnvhh.supabase.co'
const TRACKER_SERVICE_ROLE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5uaWRha2p4eGhkeGFqZ2ZudmhoIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODczNTIwNCwiZXhwIjoyMDc0MzExMjA0fQ.UW1b-v6xQ7ljDqhtQkWT7RlJCug2bhwNVUTKYxRtDFM'

const HEART_SYNC_URL = 'https://esjkdlviakjdlfephipp.functions.supabase.co/crm-tracker-sync'
const HEART_SECRET = '9f2b7c1a4d6e8f03b5a2c9d0e7f1a4b2'
const HEART_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVzamtkbHZpYWtqZGxmZXBoaXBwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTkyNTk3NjUsImV4cCI6MjA3NDgzNTc2NX0.mCDLzCeVi_P_Gi0xN7Tdee6jVlywfz0fgqRNdrDnxI8'

const PAGE_SIZE = 200

const tracker = createClient(TRACKER_URL, TRACKER_SERVICE_ROLE, {
  auth: { persistSession: false },
})

const chunk = (array, size) => {
  const result = []
  for (let i = 0; i < array.length; i += size) {
    result.push(array.slice(i, i + size))
  }
  return result
}

const run = async () => {
  console.log('Carregando leads do CRM Tracker...')
  const { data, error } = await tracker
    .from('leads_captura')
    .select('*')

  if (error) {
    console.error('Falha ao carregar leads:', error)
    process.exit(1)
  }

  if (!data.length) {
    console.log('Nenhum lead encontrado para sincronizar.')
    return
  }

  console.log(`Encontrados ${data.length} leads. Enviando ao CRM Heart...`)

  const batches = chunk(data, PAGE_SIZE)
  let inserted = 0
  let rejected = 0

  for (const batch of batches) {
    const response = await fetch(HEART_SYNC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CRM-TRACKER-SECRET': HEART_SECRET,
        Authorization: `Bearer ${HEART_ANON_KEY}`,
      },
      body: JSON.stringify({ leads: batch }),
    })

    const payload = await response.json()

    if (!response.ok) {
      console.error('Erro ao enviar batch:', payload)
      process.exit(1)
    }

    inserted += payload?.inserted ?? 0
    rejected += payload?.rejected?.length ?? 0
    console.log(`Batch enviado: inserted=${payload?.inserted ?? 0}, rejected=${payload?.rejected?.length ?? 0}`)
  }

  console.log('Sincronização concluída.')
  console.log(`Total inserido: ${inserted}`)
  console.log(`Total rejeitado: ${rejected}`)
}

run().catch((error) => {
  console.error('Falha geral na sincronização:', error)
  process.exit(1)
})
