# Plano de Testes End-to-End — CRM Heart

Este roteiro cobre os cenários críticos descritos na task 17.1. Cada bloco apresenta pré‑condições, passos detalhados e resultados esperados. Execute os fluxos em um ambiente integrado com Supabase, Autentique, Evolution API e Dify configurados.

## 1. Conversão Lead → Negócio → Contrato
- **Pré-condições**: Instância ativa, serviço cadastrado, usuário vendedor autenticado.
- **Passos**:
  1. Criar lead via `/leads` (nome, telefone, e-mail).
  2. Movê-lo para “Convertidos”; confirmar mensagem de sucesso.
  3. Abrir o negócio recém-criado em `/deals`; preencher campos obrigatórios.
  4. Gerar contrato, revisar conteúdo e enviar pelo Autentique.
  5. No Autentique sandbox, assinar como cliente.
- **Resultados esperados**:
  - Lead duplicado em `deals` com histórico intacto.
  - Registros em `contratos` atualizados (`contrato_status` e `document_id`).
  - Notificações/arquivo assinado disponíveis; log registrado em `logs_master`.

## 2. Integração Autentique (Envio/Retorno)
- **Pré-condições**: Function `autentique-send-contract` ativa, webhook configurado.
- **Passos**:
  1. Acionar envio manual do contrato em um deal existente.
  2. Acompanhar logs em `/contracts/tracking`.
  3. Usar Autentique para rejeitar e posteriormente assinar o documento.
- **Resultados esperados**:
  - Atualizações em tempo real via webhook (`autentique-webhook`).
  - Campos `deal_copia_contrato_assinado` e `contrato_status` refletindo status final.
  - Entradas correspondentes em `logs_master`.

## 3. WhatsApp + AI (Evolution + Dify)
- **Pré-condições**: Instância conectada com AI vinculada; n8n e Dify operacionais.
- **Passos**:
  1. Enviar mensagem de teste via Evolution para um lead; validar recebimento no frontend.
  2. Usar o Quebrador de Objeções para dialogar com a AI; registrar feedback (sim/não).
  3. Desconectar a instância e observar alertas NTFY.
- **Resultados esperados**:
  - Mensagens replicadas para Supabase externo via `replicateConversation`.
  - Evolução de métricas em “AIs” e `metricas_ais`.
  - Logs de desconexão e feedback em `logs_master`.

## 4. Controle de Acesso e Perfis
- **Pré-condições**: Usuários admin, vendedor e convidado.
- **Passos**:
  1. Verificar telas restritas (Serviços, Instâncias, Métricas) com cada perfil.
  2. Executar consulta CPF como vendedor; validar rate limit e logs.
  3. Iniciar remarketing e disparo em massa; acompanhar replicação e permissões.
- **Resultados esperados**:
  - Redirecionamentos/erros 403 quando aplicável.
  - `logs_master` contendo auditoria das ações.
  - Rate limiting devolvendo HTTP 429 após exceder cotas.

## Evidências e Registro
- Capturar prints ou HAR das chamadas principais.
- Exportar métricas dos testes (tempo, status) e anexar ao repositório (`docs/testing/reports/YYYY-MM-DD.md`).
- Registrar falhas com ambiente, dados usados e payloads na planilha de QA.

## Checklist de Finalização
- Todos os testes acima executados e aprovados.
- Funções observadas no painel Supabase sem erros nos logs.
- Issues abertas para quaisquer pendências restantes, com prioridade e responsável definidos.
