# Requirements Document - CRM Heart Etapa 02

## Introduction

O CRM Heart Etapa 02 é um sistema completo de gestão de relacionamento com clientes que integra WhatsApp, IA e automações. O sistema permite gerenciar leads desde a captura até a conversão em negócios, com funcionalidades avançadas de atendimento automatizado, geração de contratos e métricas detalhadas.

O projeto utiliza Supabase como backend (banco de dados, autenticação, storage e edge functions), Evolution API para integração WhatsApp, IPData para geolocalização, além de integrações com Dify (IA), n8n (automações) e Autentique (assinatura eletrônica de contratos).

## Requirements

### Requirement 1 - Gestão de Leads

**User Story:** Como um vendedor, eu quero visualizar e gerenciar meus leads em um kanban interativo, para que eu possa acompanhar o progresso de cada lead através do funil de vendas.

#### Acceptance Criteria

1. WHEN o usuário acessa a sessão Leads THEN o sistema SHALL exibir um kanban com 4 colunas: "Leads novos", "Em atendimento", "Descartados", "Convertidos"
2. WHEN o usuário visualiza o kanban THEN o sistema SHALL mostrar apenas leads onde vendedor_responsavel = usuário logado
3. WHEN o usuário arrasta um lead entre colunas THEN o sistema SHALL atualizar o status do lead na tabela leads_captura
4. WHEN o usuário move um lead para "Convertidos" THEN o sistema SHALL clonar os dados para a tabela deals mantendo o mesmo ID
5. WHEN o usuário move um lead para "Descartados" THEN o sistema SHALL abrir modal obrigatório com 8 motivos predefinidos
6. WHEN o usuário utiliza a busca THEN o sistema SHALL filtrar leads por nome e realçar no kanban
7. WHEN o usuário aplica filtro de data THEN o sistema SHALL mostrar leads conforme período selecionado (Hoje, Esta semana, Este mês, Todo período, intervalos anuais)

### Requirement 2 - Gestão de Negócios

**User Story:** Como um vendedor, eu quero gerenciar negócios convertidos com formulários detalhados e geração de contratos, para que eu possa finalizar vendas de forma profissional.

#### Acceptance Criteria

1. WHEN o usuário acessa a sessão Negócios THEN o sistema SHALL exibir kanban com 4 colunas: "Negócios novos", "Contrato enviado", "Contrato assinado", "Contrato rejeitado"
2. WHEN o usuário clica em um card de negócio THEN o sistema SHALL abrir modal/side panel com todos os campos editáveis
3. WHEN o usuário preenche dados do negócio THEN o sistema SHALL aplicar máscaras (CPF: 000.000.000-00, CEP: 00000-000) e validações
4. WHEN o usuário seleciona serviço THEN o sistema SHALL carregar opções da tabela de serviços criados
5. WHEN o usuário seleciona forma de pagamento e parcelas THEN o sistema SHALL recalcular valor por parcela automaticamente
6. WHEN o usuário faz upload de documentos THEN o sistema SHALL armazenar nos buckets: arquivos_deals e audios_deals
7. WHEN o usuário clica "Gerar contrato" THEN o sistema SHALL preencher template com dados do negócio e mostrar preview editável
8. WHEN o usuário envia contrato THEN o sistema SHALL criar documento no Autentique via API e definir signatários
9. WHEN contrato é enviado via Autentique THEN o sistema SHALL armazenar document_id e atualizar status para "Contrato enviado"
10. WHEN usuário escolhe método de envio THEN o sistema SHALL suportar WhatsApp, Email, SMS ou Link de compartilhamento via Autentique
11. WHEN contrato é assinado/rejeitado THEN o sistema SHALL receber webhook do Autentique e atualizar contrato_status automaticamente

### Requirement 3 - Gestão de Serviços

**User Story:** Como um administrador, eu quero cadastrar e gerenciar serviços oferecidos pela empresa, para que os vendedores possam associá-los aos negócios.

#### Acceptance Criteria

1. WHEN o usuário admin acessa Serviços THEN o sistema SHALL mostrar lista de serviços com nome, preço, parcela máxima, contrato vinculado e formas de pagamento
2. WHEN o usuário admin clica "Criar" THEN o sistema SHALL abrir modal para cadastrar novo serviço
3. WHEN o usuário admin vincula contrato ao serviço THEN o sistema SHALL usar esse template na geração de contratos para negócios deste serviço
4. WHEN usuário não é admin THEN o sistema SHALL ocultar completamente a sessão Serviços da interface (visível apenas para admin)

### Requirement 4 - Gestão de Contratos

**User Story:** Como um administrador, eu quero gerenciar templates de contratos com variáveis dinâmicas, para que os vendedores possam gerar contratos personalizados automaticamente.

#### Acceptance Criteria

1. WHEN o usuário admin acessa Contratos THEN o sistema SHALL mostrar interface para upload de templates e gerência de variáveis
2. WHEN o usuário admin faz upload de template THEN o sistema SHALL aceitar arquivos com variáveis no formato {{variavel}}
3. WHEN o usuário admin define variável THEN o sistema SHALL cadastrar chave e associar ao template correspondente
4. WHEN vendedor gera contrato em Negócios THEN o sistema SHALL substituir variáveis pelos dados do card automaticamente
5. WHEN template é processado THEN o sistema SHALL gerar arquivo DOCX/PDF compatível com Autentique
6. WHEN usuário não é admin THEN o sistema SHALL ocultar completamente a sessão Contratos da interface (visível apenas para admin)

### Requirement 5 - Gestão de Equipe

**User Story:** Como um administrador, eu quero gerenciar a equipe de vendedores com controle de acesso e monitoramento de atividade, para que eu possa manter segurança e acompanhar produtividade.

#### Acceptance Criteria

1. WHEN o usuário admin acessa Equipe THEN o sistema SHALL mostrar lista com foto, nome, email, telefone, última atividade, status online/offline e role
2. WHEN o usuário admin clica "Convidar" THEN o sistema SHALL enviar convite via Auth do Supabase e criar registro na tabela equipe
3. WHEN usuário aceita convite THEN o sistema SHALL atualizar status de "Pendente" para "Online" e coletar IP/geolocalização via IPData
4. WHEN o usuário admin demite alguém THEN o sistema SHALL remover do Auth, adicionar IP à blacklist e bloquear acessos futuros
5. WHEN usuário faz login THEN o sistema SHALL atualizar presença em tempo real na interface
6. WHEN usuário não é admin THEN o sistema SHALL ocultar completamente a sessão Equipe da interface (visível apenas para admin)

### Requirement 6 - Consulta de CPF

**User Story:** Como um vendedor, eu quero consultar situação financeira de CPFs, para que eu possa qualificar melhor os leads antes de prosseguir com a venda.

#### Acceptance Criteria

1. WHEN o usuário acessa Consultar CPF THEN o sistema SHALL exibir formulário com campo CPF (máscara 000.000.000-00)
2. WHEN o usuário submete consulta THEN o sistema SHALL enviar webhook para n8n e aguardar resposta
3. WHEN consulta retorna dados THEN o sistema SHALL renderizar resultado na tela e salvar log na tabela consultas
4. WHEN consulta falha THEN o sistema SHALL exibir toast "CPF não encontrado"
5. WHEN consulta é realizada THEN o sistema SHALL registrar user_id, search_cpf, response_data, search_status, error_message, usuario_que_consultou

### Requirement 6.1 - Gestão de Contratos Digitais

**User Story:** Como um vendedor, eu quero acompanhar o status dos contratos enviados para assinatura, para que eu possa fazer follow-up adequado com os clientes.

#### Acceptance Criteria

1. WHEN usuário acessa sessão Contratos THEN o sistema SHALL mostrar lista de contratos onde vendedor_responsavel = usuário logado
2. WHEN lista é exibida THEN o sistema SHALL mostrar colunas: deal_name, deal_phone, deal_email, contrato_status, created_at
3. WHEN contrato é criado no Autentique THEN o sistema SHALL armazenar na tabela contratos: user_id, deal_name, deal_phone, deal_email, vendedor_responsavel, contrato_template, contrato_nome, contrato_metodo, contrato_status, document_id_autentique
4. WHEN status muda no Autentique THEN o sistema SHALL atualizar contrato_status com valores: "enviado", "visualizado", "assinado", "rejeitado", "expirado"
5. WHEN contrato é assinado THEN o sistema SHALL baixar PDF final e armazenar URL em contrato_copia
6. WHEN usuário filtra contratos THEN o sistema SHALL permitir filtro por status e período (apenas contratos próprios)

### Requirement 7 - Gestão de Instâncias WhatsApp

**User Story:** Como um administrador, eu quero gerenciar instâncias de WhatsApp com QR codes e vinculação de AIs, para que o sistema possa automatizar atendimentos via WhatsApp.

#### Acceptance Criteria

1. WHEN o usuário admin acessa Instâncias THEN o sistema SHALL mostrar cards com total, conectadas, aguardando e desconectadas
2. WHEN o usuário admin clica "Conectar instância" THEN o sistema SHALL abrir modal para nomear e criar nova instância
3. WHEN instância é criada THEN o sistema SHALL mostrar botões: "Gerar QR", "Excluir" e "Definir AI"
4. WHEN o usuário clica "Gerar QR" THEN o sistema SHALL mostrar QR Code para pareamento via Evolution API
5. WHEN instância conecta THEN o sistema SHALL atualizar status para "Conectado" e enviar notificação
6. WHEN instância desconecta THEN o sistema SHALL enviar alerta via cURL ao ntfy
7. WHEN o usuário define AI THEN o sistema SHALL vincular instância ao agente configurado na sessão AIs
8. WHEN usuário não é admin THEN o sistema SHALL ocultar completamente a sessão Instâncias da interface (visível apenas para admin)

### Requirement 8 - Gestão de AIs

**User Story:** Como um administrador, eu quero configurar agentes de IA do Dify para automatizar atendimentos, para que o sistema possa qualificar leads automaticamente via WhatsApp.

#### Acceptance Criteria

1. WHEN o usuário admin acessa AIs THEN o sistema SHALL mostrar interface para criar novas entidades
2. WHEN o usuário clica "Nova Entidade" THEN o sistema SHALL listar agentes disponíveis do Dify para seleção
3. WHEN entidade é criada THEN o sistema SHALL mostrar métricas: leads atendidos, contactados, transferidos, descartados
4. WHEN AI atende lead THEN o sistema SHALL registrar log na tabela metricas_ais com entidade, horário, ação e lead alvo
5. WHEN AI finaliza atendimento THEN o sistema SHALL atualizar lead_status na tabela leads_captura
6. WHEN configurado remarketing THEN o sistema SHALL enviar mensagens com delay para leads não qualificados/desqualificados/transferidos
7. WHEN mensagem de remarketing é configurada THEN o sistema SHALL permitir uso de variáveis personalizadas no formato {{variavel}} baseadas nas colunas das tabelas leads_captura e deals
8. WHEN mensagem é enviada THEN o sistema SHALL substituir variáveis pelos dados reais do lead/deal (ex: {{lead_first_name}}, {{deal_phone}}, {{lead_email}})
7. WHEN usuário não é admin THEN o sistema SHALL ocultar completamente a sessão AIs da interface (visível apenas para admin)

### Requirement 9 - Quebrador de Objeções

**User Story:** Como um vendedor, eu quero usar IA para quebrar objeções de leads com contexto da conversa, para que eu possa melhorar minha taxa de conversão.

#### Acceptance Criteria

1. WHEN o usuário acessa Quebrador de Objeções THEN o sistema SHALL solicitar nome do lead com autocompletar restrito aos leads do usuário
2. WHEN lead é selecionado THEN o sistema SHALL transformar UI em chat estilo ChatGPT
3. WHEN chat inicia THEN o sistema SHALL obter contexto completo da conversa via ID do lead em outro Supabase
4. WHEN usuário envia objeção THEN o sistema SHALL enviar webhook para Dify e retornar proposta de quebra
5. WHEN AI responde THEN o sistema SHALL solicitar voto SIM/NÃO sobre qualidade da resposta
6. WHEN voto é dado THEN o sistema SHALL registrar em quebrador_obj e enviar feedback ao Dify para treinamento
7. WHEN usuário finaliza THEN o sistema SHALL encerrar chat mantendo disponível por 24h na UI

### Requirement 10 - Disparos em Massa

**User Story:** Como um vendedor, eu quero enviar campanhas de WhatsApp para segmentos específicos de leads, para que eu possa reativar leads inativos e gerar novas oportunidades.

#### Acceptance Criteria

1. WHEN o usuário acessa Disparos em Massa THEN o sistema SHALL mostrar opções de segmentação: por status/tempo, lista CSV ou inserção manual
2. WHEN usuário configura campanha THEN o sistema SHALL permitir definir nome, instâncias, tipo de envio e funil de mensagens
3. WHEN usuário configura funil THEN o sistema SHALL permitir ordem e conteúdo (mensagem, áudio, imagem) com horário de envio
4. WHEN usuário escreve mensagem THEN o sistema SHALL permitir uso de variáveis personalizadas no formato {{variavel}} baseadas nas colunas das tabelas leads_captura e deals
5. WHEN mensagem é enviada THEN o sistema SHALL substituir variáveis pelos dados reais de cada lead/deal destinatário
6. WHEN campanha é executada THEN o sistema SHALL enviar mensagens via instâncias configuradas
7. WHEN disparo é realizado THEN o sistema SHALL registrar log na tabela disparos_em_massa
8. WHEN usuário seleciona leads THEN o sistema SHALL mostrar apenas leads/negócios onde vendedor_responsavel = usuário logado

### Requirement 11 - Headers e Métricas

**User Story:** Como um vendedor, eu quero visualizar métricas em tempo real das minhas atividades, para que eu possa acompanhar meu desempenho e tomar decisões baseadas em dados.

#### Acceptance Criteria

1. WHEN o usuário acessa Leads THEN o sistema SHALL mostrar cards: Total de leads hoje, Leads novos hoje, Leads descartados hoje, Leads convertidos hoje
2. WHEN o usuário acessa Negócios THEN o sistema SHALL mostrar cards: Total de contratos gerados hoje, Contratos enviados hoje, Contratos assinados hoje, Contratos rejeitados hoje
3. WHEN o usuário admin acessa Instâncias THEN o sistema SHALL mostrar cards: Total de instâncias, Conectadas, Aguardando, Desconectadas
4. WHEN métricas são calculadas THEN o sistema SHALL usar created_at para totais/novos e updated_at para status finais
5. WHEN dados mudam THEN o sistema SHALL atualizar métricas em tempo real

### Requirement 12 - Autenticação e Segurança

**User Story:** Como um usuário do sistema, eu quero fazer login seguro com controle de acesso baseado em roles, para que apenas pessoas autorizadas possam acessar funcionalidades específicas.

#### Acceptance Criteria

1. WHEN usuário faz primeiro login THEN o sistema SHALL coletar IP e geolocalização via IPData e armazenar na tabela equipe
2. WHEN usuário é admin THEN o sistema SHALL mostrar todas as sessões (Instâncias, Contratos, Equipe, Serviços, AIs)
3. WHEN usuário não é admin THEN o sistema SHALL ocultar sessões restritas
4. WHEN usuário é demitido THEN o sistema SHALL adicionar IP à blacklist e bloquear acessos futuros
5. WHEN ação é realizada THEN o sistema SHALL registrar em logs_master para auditoria

### Requirement 13 - Integração com Autentique

**User Story:** Como um vendedor, eu quero enviar contratos para assinatura eletrônica via Autentique, para que eu possa finalizar negócios de forma digital e segura.

#### Acceptance Criteria

1. WHEN contrato é gerado THEN o sistema SHALL criar documento no Autentique via POST /api/v2/documents com template preenchido
2. WHEN documento é criado THEN o sistema SHALL definir signatários usando dados do negócio (nome, email, CPF, telefone)
3. WHEN signatários são definidos THEN o sistema SHALL configurar ordem de assinatura e campos obrigatórios
4. WHEN contrato é enviado THEN o sistema SHALL escolher método de entrega: email, SMS, WhatsApp ou link direto
5. WHEN Autentique processa envio THEN o sistema SHALL receber webhook com status e armazenar document_id na tabela contratos
6. WHEN documento é assinado THEN o sistema SHALL receber webhook "document.signed" e atualizar contrato_status para "assinado"
7. WHEN documento é rejeitado THEN o sistema SHALL receber webhook "document.rejected" e atualizar contrato_status para "rejeitado"
8. WHEN documento é visualizado THEN o sistema SHALL receber webhook "document.viewed" e registrar evento
9. WHEN assinatura é concluída THEN o sistema SHALL baixar PDF assinado via GET /api/v2/documents/{id}/download
10. WHEN PDF é baixado THEN o sistema SHALL armazenar em dois locais: no bucket contratos_assinados do Supabase Storage e na coluna contrato_copia da tabela deals 
11. WHEN erro ocorre THEN o sistema SHALL registrar em logs_master e notificar usuário sobre falha no envio

### Requirement 14 - Integrações Externas

**User Story:** Como administrador do sistema, eu quero que o CRM se integre automaticamente com serviços externos, para que os dados fluam entre sistemas sem intervenção manual.

#### Acceptance Criteria

1. WHEN lead é capturado THEN o sistema CRM Tracker SHALL enviar dados via edge functions para a tabela leads_captura do CRM Heart
2. WHEN instância desconecta THEN o sistema SHALL enviar notificação via ntfy
3. WHEN conversa ocorre THEN o sistema SHALL replicar dados para Supabase externo via edge functions para histórico/RAG
4. WHEN consulta CPF é feita THEN o sistema SHALL integrar com n8n via webhook
5. WHEN usuário faz primeiro login THEN o sistema SHALL coletar dados de geolocalização via IPData API