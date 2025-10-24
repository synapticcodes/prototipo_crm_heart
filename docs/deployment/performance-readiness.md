# Performance e Preparação para Deploy — CRM Heart

## 1. Banco de Dados
- **Índices recomendados**
  - `leads_captura (created_at)` e `(updated_at)` — suporte às métricas diárias e relatórios.
  - `deals (created_at)`, `(updated_at)`, `(deal_status)` — filtros frequentes.
  - `instancias (status)` — dashboards em tempo real.
  - Verificar `logs_master` para volume; adicionar índices parciais por `action` conforme crescimento.
- **Vacuum/Analyze**: agendar semanalmente para manter estatísticas.
- **Advisors Supabase**: revisar painel após cada deploy.

## 2. Edge Functions
- **Variáveis obrigatórias**: `ALLOWED_ORIGINS`, `RATE_LIMIT_TTL`, `RATE_LIMIT_MAX`, `CRM_TRACKER_SECRET`, `RAG_SUPABASE_URL`, `RAG_SUPABASE_SERVICE_ROLE_KEY`, `NTFY_URL`, `N8N_WEBHOOK_URL` etc.
- **Rate limiting**: ajustes globais via variáveis (default 60 req/60s). Adequar conforme tráfego.
- **Observabilidade**: monitorar logs no painel Supabase; configurar alertas para 4xx/5xx anormais.

## 3. Frontend
- **Bundles**: executar `pnpm build` e inspecionar `apps/web/dist` (usar `pnpm dlx source-map-explorer` se necessário).
- **Caching**: headers aplicados no serviço de hospedagem (Vercel/Netlify) para assets estáticos.
- **Sensible defaults**: formulários com validação imediata, mensagens contextualizadas.

## 4. Fluxos Críticos (Pré-go live)
- Executar plano `docs/testing/e2e-regression-plan.md` e registrar evidências.
- Validar replicação RAG (confirme inserts no Supabase externo).
- Conferir notificações NTFY enviadas durante desconexão de instância.
- Garantir response time médio < 500ms nas functions monitoradas (`crm-tracker-sync`, `cpf-consultation`).

## 5. Checklist de Deploy
1. ✅ Atualizar CLI (`supabase update`) e `pnpm install`.
2. ✅ `pnpm lint` e `pnpm build` sem erros.
3. ✅ `supabase functions deploy` para funções modificadas.
4. ✅ Revisar variáveis de ambiente em Supabase Dashboard e plataforma de hospedagem do frontend.
5. ✅ Realizar smoke test pós-deploy (login, leads, deals, métricas, CPF, disparos).
6. ✅ Abrir release notes destacando mudanças, migrações e ações pós-deploy.

## 6. Próximos passos sugeridos
- Implementar cache em Redis para métricas em dashboards com alto volume.
- Adicionar testes automatizados (Vitest/Playwright) para cenários críticos.
- Avaliar compressão e HTTP/2 no CDN/front.
