0) Roadmap macro
1.	Etapa 01 — API de Conversões 2.0
2.	Etapa 02 — Implementar o CRM Básico (escopo detalhado neste PRD)
3.	Etapa 03 — Sistema de atendimento por AI
4.	Etapa 04 — CRM Avançado
5.	Etapa 05 — Integração com disparos em massa
6.	Etapa 06 — Conexão com a Database Central
 
1) Tech stack (Etapa 02 — CRM Básico)
•	Supabase: banco de dados, autenticação, storage e edge functions.
•	Vite: frontend (UX) e build tooling.
•	Dify: orquestração de agentes de AI.
•	n8n: automações e webhooks operacionais.
•	IPData: Guarda os dados de geo dos usuários que logam no sistema
 
2) Back end (Etapa 02)

2.1) Arquitetura de projetos
•	Criar projeto Supabase: CRM Heart (armazena e serve dados do CRM).
•	Sincronização com projeto Supabase: CRM Tracker (fonte de leads).
•	Fluxo: _CRM Tracker_ → (edge functions) → _CRM Heart_.

2.2) Tabelas sincronizadas (existentes)

leads_captura
•	Origem: edge functions em outro Supabase.
•	Uso no frontend (Sessão “Leads”): exibir apenas colunas:
o	lead_first_name, lead_last_name, lead_phone, lead_email,
o	lead_status, motivo_descarte, vendedor_responsavel,
o	created_at, updated_at.
 
3) Novas tabelas (Etapa 02)

Nota: Nomes e colunas preservam o vocabulário original. Pequenos ajustes de ortografia e consistência foram aplicados.

3.1) 
deals
•	Colunas:
o	deal_first_name, deal_last_name, deal_full_name, deal_phone, deal_email, deal_status,
o	deal_cpf, deal_rg, deal_rua, deal_numero, deal_bairro, deal_cidade, deal_estado, deal_cep,
o	deal_servico, deal_valor_contrato, deal_forma_pagamento, deal_parcelas, parcelas_datas,
o	deal_documento_frente, deal_documento_verso, deal_audio, deal_copia_contrato_assinado, deal_comprovante_residencia,
o	vendedor_responsavel, created_at, updated_at.
•	Preenchimento automático: deal_first_name, deal_last_name, deal_phone, deal_email → copiados de leads_captura quando o lead é movido para o kanban Negociação no frontend.
•	Preenchimento manual (frontend): demais campos.

3.2) 
equipe
•	Colunas: id, user_name, user_email, role, ip_address, created_at, updated_at.
•	Origem de dados: id, user_name, user_email pelo Auth do Supabase.
•	Definição de role: via frontend (admin) pela funcionalidade de convite.

3.3) 
AIs
•	Objetivo: parametrizar integração com modelos/agentes de AI.
•	Observação: modelagem detalhada será definida colaborativamente.
•	Campo necessário: entidade (nome identificador do agente configurado).

3.4) 
instancias
•	Objetivo: integrações com API de WhatsApp.
•	Observação: colunas serão definidas em conjunto.
•	Requisito funcional: instâncias conectadas devem poder:
o	realizar chamadas aos leads via AI;
o	ser usadas como origem para o botão de contato via WhatsApp na LP;
o	aparecer somente se status = "conectada".

3.5) 
metricas_ais
•	Objetivo: registrar métricas do pré atendimento por AI.
•	Chave: obter o ID do lead a partir de leads_captura e atendê lo.
•	Efeito: status final da AI atualiza a coluna lead_status em leads_captura.
•	Métrica de remarketing: indicar se houve remarketing no atendimento.
•	Colunas:
o	entidade (relacionada à tabela AIs),
o	leads_atendidos, leads_contactados, atendido_em, lead_scoring,
o	leads_desqualificados, leads_qualificados, leads_transferidos,
o	motivo_desqualificacao.

3.6) 
metricas_closers
•	Objetivo: métricas de atendimento dos closers (movimento no kanban).
•	Colunas: lead_first_name, lead_last_name, lead_phone, lead_email, status_atendimento, motivo_desqualificacao, vendedor_responsavel, created_at, updated_at.

3.7) 
consultas
•	Objetivo: logar consultas de CPF feitas na sessão Consultar CPF (n8n no frontend).
•	Colunas: id, user_id, search_cpf, response_data, search_status, error_message, usuario_que_consultou, created_at, updated_at.

3.8) 
contratos
•	Objetivo: integrar com API do Autentique (envio webhooks de eventos: assinado, rejeitado, aberto, etc.).
•	Uso frontend: sessão Contratos.
•	Colunas: id, user_id, deal_name, deal_phone, deal_email, vendedor_responsavel, contrato_template, contrato_nome, contrato_metodo, contrato_status, contrato_copia, created_at, updated_at.

3.9) 
quebrador_obj
•	Objetivo: logar respostas do sistema de quebra de objeções (Dify) usadas pelos vendedores.
•	Colunas: input_objecao, output_objecao, usuario_que_consultou, nome_do_lead, idade_lead, status_votacao, created_at, updated_at.

3.10) 
disparos_em_massa
•	Objetivo: log de disparos em massa originados no frontend.
•	Colunas: instancia, alvo, mensagem, abertura, resposta, created_at, updated_at.

3.11) 
logs_master
•	Objetivo: auditar ações internas e externas ao CRM.
•	Colunas: id, user_id, user_name, user_email, action, details, stage, created_at.
 
4) Front end (Etapa 02)

4.1) Sessão 01 — 
Leads
•	Header (cards):
o	Total de leads hoje
o	Leads novos hoje
o	Leads descartados hoje
o	Leads convertidos hoje
•	Kanban (4 colunas): Leads novos → Em atendimento → Descartados → Convertidos.
o	Drag & drop entre etapas.
o	Escopo de visualização: restringir aos leads cujo vendedor_responsavel = usuário logado (leads_captura).
o	Busca: filtro por nome do lead (realça no kanban).
o	Filtro de data: calendário com presets Hoje (default), Esta semana, Este mês, Todo período e intervalos anuais (ex.: 2024–2025).
o	Cálculo dos cards:
	created_at → Total de leads / Leads novos hoje;
	updated_at → Leads descartados / Leads convertidos.
o	Cores (sutil):
	Lead novo = azul claro
	Em atendimento = amarelo
	Descartados = vermelho
	Convertidos = verde
•	Card do lead (kanban): Nome (first + last), Telefone, Email (de leads_captura).
•	Regras de transição:
o	Se mover para Convertidos: gravar e clonar para a Sessão 02 — Negócios. Deve-se manter o mesmo ID do lead no negócios.
o	Se mover para Descartados: abrir modal com motivo obrigatório:
1.	Sem dinheiro
2.	Curioso
3.	Reclame Aqui
4.	Achou que é golpe
5.	Dívida menor que o valor do serviço
6.	Achou que fosse empréstimo
7.	Vácuo
8.	Número errado

4.2) Sessão 02 — 
Negócios
•	Header (cards):
o	Total de contratos gerados hoje
o	Contratos enviados hoje
o	Contratos assinados hoje
o	Contratos rejeitados hoje
•	Kanban (4 colunas): Negócios novos → Contrato enviado → Contrato assinado → Contrato rejeitado.
o	Drag & drop; escopo por vendedor_responsavel (tabela deals).
o	Busca: por nome do negócio.
o	Filtro de data: igual ao de Leads.
o	Cálculo dos cards:
	created_at → Total de contratos gerados hoje;
	updated_at → Enviado / Assinado / Rejeitado.
o	Cores (sutil):
	Negócios novos = azul claro
	Contrato enviado = amarelo
	Contrato rejeitado = vermelho
	Contrato assinado = verde
•	Card do negócio: Nome (first + last), Telefone, Email (de deals).
•	Detalhe do negócio (modal/side panel):
o	Campos e formatos:
	Nome completo (texto)
	CPF (formato 000.000.000-00)
	RG (número)
	Rua (texto)
	Número (número)
	Bairro (texto)
	Cidade (texto)
	Estado (texto)
	CEP (formato 00000-000)
	Serviço (seleção dos serviços criados em Sessão 03 — Serviço)
	Valor contrato (formato R$)
	Forma de pagamento (PIX, Boleto à vista, Bolecard, Cartão de crédito, Boleto bancário — parametrizados em Serviços)
	Parcelas (1x a 36x sem juros; ao selecionar, recalcula valor por parcela)
	Datas das parcelas (seleção da 1ª data; as demais seguem mensalmente)
	Documento frente (upload → bucket arquivos_deals)
	Documento verso (upload → bucket arquivos_deals)
	Áudio (upload → bucket audios_deals)
	Comprovante de residência (upload → bucket arquivos_deals)
	Cópia do contrato assinado (preenchido automaticamente via API Autentique)
o	Persistência: salva no card e atualiza deals.
o	Ação “Gerar contrato”:
	Preenche variáveis a partir da Sessão 04 — Contratos.
	Gera arquivo DOCX com preview editável (botão Editar).
	Enviar contrato: abre opções de envio (WhatsApp / Email / SMS / Link de compartilhamento).
	Envio realizado via API do Autentique.
•	Integração com contratos (Supabase): id, user_id, deal_name, deal_phone, deal_email, vendedor_responsavel, contrato_nome, contrato_metodo, contrato_template, contrato_status, contrato_copia.

4.3) Sessão 03 — 
Serviço
•	Ações: botão Criar abre modal para cadastrar serviços (nome, valor médio, parcelas máximas).
•	Lista: mostrar nome do serviço, preço, parcela máxima, contrato vinculado, formas de pagamento disponíveis.
•	Vínculo de contrato: permite fixar um contrato (da Sessão Contratos) ao serviço; usado na geração em Negócios.
•	Permissões: somente admin pode adicionar/alterar/excluir.

4.4) Sessão 04 — 
Contratos
•	Upload de templates: botão Carregar — subir template com variáveis {{variavel}} (ex.: {{cpf}}, {{nome_completo}}).
•	Gerência de variáveis: botão Definir variável — cadastrar chaves variáveis; manter lista com a coluna “template associado”.
•	Geração: Negócios deve preencher os campos do template com dados do card.
•	Permissões: acesso somente admin.
•	Integração com contratos.contrato_template.

4.5) Sessão 05 — 
Equipe
•	Lista: foto, nome completo, email, telefone, data da última atividade, status (online/offline), role.
•	Tempo real: exibir presença online do usuário (sessão ativa).
•	Permissões: somente admin.
•	Convidar: botão Convidar → modal com Nome completo e Email → envia convite pelo Auth do Supabase.
o	Após envio, status = Pendente; ao autenticar, muda para Online.
o	Todas as ações refletem na tabela equipe.
•	Cores de status: Online = verde; Offline = vermelho; Pendente = laranja.
•	Demitir: remove do Auth e do CRM; captura ip_address (de equipe) e adiciona a blacklist para bloquear acessos.
•	IP e geolocalização: usar IPData no primeiro login para popular ip_address e metadados.

4.6) Sessão 06 — 
Consultar CPF
•	UI: formulário “Consulta de CPF” com campo CPF (máscara 000.000.000-00) e CTA Buscar Situação Financeira.
•	Fluxo: submit → webhook n8n → resposta → render do resultado.
•	Persistência (consultas): user_id, search_cpf, response_data, search_status, error_message, usuario_que_consultou, created_at.
•	Erros: exibir toast “CPF não encontrado”.
•	Permissões: todos os usuários podem acessar e executar.

4.7) Sessão 07 — 
Instâncias
•	Header (cards): Total de instâncias; Conectadas; Aguardando; Desconectadas.
•	Conectar instância: botão abre modal para nomear a instância; após Criar, aparece no bloco “Instâncias conectadas” com botões:
1.	Gerar QR → abre modal com QR Code para pareamento. Status muda para Conectado quando a API do WhatsApp confirmar. Enquanto sem parear: Aguardando.
2.	Excluir → remove via API do WhatsApp, do Supabase (instancias) e do frontend.
3.	Definir AI → modal lista as AIs criadas (Sessão AIs) para vincular à instância; o comportamento segue o funil/configuração dessa AI.
•	Alertas: se uma instância desconectar, enviar cURL ao ntfy com o nome da instância.
•	Dados e permissões: usa tabelas instancias e AIs; visível somente ao admin.
•	IDs das instâncias: usar o ID para remarketing/disparos reconhecer a origem do primeiro contato; se a instância não existir mais, selecionar outro número válido.
•	Conversas (histórico/RAG): todas as conversas de leads e deals devem sair por edge functions (API do WhatsApp) e serem enviadas para outro Supabase (histórico + base de RAG).

4.8) Sessão 08 — 
AIs
•	Criação: botão Nova Entidade → modal lista agentes do Dify para seleção e armazenamento nesta sessão.
•	Tabela alvo: AIs.
•	Métricas por entidade (no card):
1.	Leads atendidos
2.	Leads contactados
3.	Leads transferidos
4.	Leads descartados
•	Logs (frontend): tabela com instância, horário, ação (contatado, transferido, etc.), lead alvo (de leads_captura) e entidade da instância.
•	Remarketing:
o	Configurar fluxos “If lead não respondeu, enviar mensagem (com delay)”.
o	Permitir envio de áudio, imagem e texto via API do WhatsApp.
o	Aplicar aos leads não qualificados, não desqualificados e não transferidos até a conclusão do funil.

4.9) Sessão 09 — 
Quebrador de objeções
•	Fluxo:
1.	Solicitar nome do lead (auto completar restrito aos leads do usuário atual).
2.	Transformar a UI em chat (estilo ChatGPT) com o lead selecionado.
3.	Obter contexto completo da conversa do lead via ID de leads_captura.
4.	Recuperar histórico pela API obtendo dados (DB associado por ID do lead em outro Supabase).
5.	Usuário envia a objeção; sistema responde com proposta de quebra de objeção (webhook Dify).
6.	Cada resposta do agente solicita voto (SIM/NÃO) sobre a qualidade; registrar em quebrador_obj e devolver ao Dify para auto treinamento.
7.	Finalizar encerra o chat; manter disponível por 24h no frontend (apenas UI; dados persistem no backend).
•	Permissões: todos os usuários.

4.10) Sessão 10 — 
Disparo em massa
•	Alvo da campanha:
o	Por status no kanban de Leads e Negócios + tempo (ex.: Status Vácuo nos últimos 30 dias);
o	Por lista CSV;
o	Por inserção manual (número de telefone).
•	Configuração (tela 1): nome da campanha, instâncias utilizadas, tipo de envio (status/lista/manual).
•	Configuração (tela 2): funil de mensagens (ordem e conteúdo: mensagem, áudio, imagem), horário de envio (agendado ou imediato).
•	Execução: inicia campanha imediatamente ou agenda conforme configuração.
•	Logs: escrever em disparos_em_massa.
•	Permissões: todos os usuários podem acessar; porém só podem incluir leads/negócios sob sua responsabilidade (vendedor_responsavel em leads/deals).
 
5) Regras de dados e integrações
•	Sincronização básica: _CRM Tracker_ → _CRM Heart_ via edge functions.
•	Atualização de status por AI: resultado do atendimento da AI reflete em leads_captura.lead_status.
•	Autenticação e papéis: via Supabase Auth (equipe.role).
•	Contratos: upload de template com {{variavel}}; geração DOCX em Negócios; envio pelo Autentique; webhooks atualizam contrato_status e contrato_copia.
•	WhatsApp: API para instâncias, QR Code, status, envio de mensagens (inclui remarketing e disparos); alertas via ntfy.
•	Histórico/RAG: conversas trafegam por edge functions e são replicadas para Supabase externo dedicado a histórico e RAG.
•	IP e geolocalização: coletados via IPData no primeiro login do usuário.
 
6) Regras de UI/UX (padrões transversais)
•	Modais (em vez de “boxe”) para confirmação, motivos de descarte, seleção de AI e geração de QR.
•	Máscaras e validações: CPF e CEP com máscara; campos numéricos/monetários com validação.
•	Cores discretas: azul claro (novos), amarelo (em andamento/enviado), vermelho (descartado/rejeitado), verde (convertido/assinado/online).
•	Busca e filtros consistentes entre sessões (nome + data).
•	Permissões visuais: esconder sessões restritas (Instâncias, Contratos, Equipe) de não admins.
•	Feedback: toasts para erros e confirmações (ex.: CPF não encontrado; instância conectada; contrato enviado).
 
7) Observações de modelagem pendente
•	Tabela AIs: definir chaves (ex.: id, entidade, provider, model, config_json, webhook_url, ativo, timestamps) e relacionamentos.
•	Tabela instancias: definir chaves (ex.: id, nome, status, qr_token, whatsapp_number, ai_entidade, ultimo_evento_em, metadata_json, timestamps).
•	Conformidade LGPD: manter trilhas em logs_master;  
8) Critérios de aceite (Etapa 02)
1.	Leads: kanban funcional (drag & drop), filtros, cores, clonagem para Negócios e motivo de descarte obrigatório.
2.	Negócios: kanban funcional, detalhe com todos os campos e uploads; geração/preview/edição de contrato; envio via Autentique; status refletido.
3.	Serviço: CRUD apenas para admin e vínculo de contrato a serviço.
4.	Contratos: upload de templates com variáveis cadastráveis; lista de variáveis por template; restrito a admin.
5.	Equipe: convites, status em tempo real, demissão com blacklist; dados em equipe.
6.	Consultar CPF: integração n8n com toast de erro e persistência em consultas.
7.	Instâncias: criar/conectar (QR), definir AI, excluir; alertas ntfy; IDs reconhecendo origem de contato; restrito a admin.
8.	AIs: cadastro de entidades Dify, métricas por entidade, logs, e mecanismo de remarketing por fluxo.
9.	Quebrador de objeções: chat com contexto por lead (supabase), votação SIM/NÃO, persistência em quebrador_obj e retorno ao Dify.
10.	Disparos em massa: segmentação por status/tempo, CSV e manual; configuração de funil e agendamento; logs em disparos_em_massa; respeito ao vendedor_responsavel.
 
9) Glossário breve
•	Lead: potencial cliente cadastrado em leads_captura.
•	Deal (Negócio): lead convertido em oportunidade/contrato e gerido em deals.
•	Instância: conexão ativa com a API de WhatsApp (origem de mensagens).
•	Entidade (AI): agente configurado (Dify) responsável por etapas do funil/atendimento.
•	Remarketing: contato reativo/reativo por regras de tempo ou inatividade.
•	RAG: Retrieval Augmented Generation; uso de histórico para enriquecer respostas de AI.
