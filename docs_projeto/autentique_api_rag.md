# Manual de Integração — Autentique API v2 (RAG-ready, em Markdown)

> **Objetivo:** resumo prático, limpo e organizado para uso por agentes/LLMs. Foque em autenticação, GraphQL, custos, integrações (Altair, sandbox, webhooks), erros, queries e mutations.

---

## 1) Introdução à API

**Padrão:** GraphQL  
**Endpoint:** `POST https://api.autentique.com.br/v2/graphql`

**Autenticação (Bearer Token)**
```http
Authorization: Bearer SUA_CHAVE_AQUI
Content-Type: application/json
```

**Contexto de autenticação:** em nome de um **usuário** ou **organização**.

**Limites de requisições (exemplos):**
- Plano gratuito: ~ **60 req/min**
- Planos pagos: ~ **200 req/min**
- Sandbox: ~ **10 req/min**

**Por que GraphQL (vs REST):**
- Seleção de campos sob demanda (menos tráfego).
- Tipagem forte; um único endpoint; cliente define a estrutura.

---

## 2) Custos e Planos (referências indicativas)

- **Criar documento:** ~ **R$ 0,06** por documento.
- **Assinatura via e-mail:** ~ **R$ 0,013** por signatário.
- **Assinatura via WhatsApp:** ~ **R$ 0,12** por signatário.
- **Queries:** ~ **R$ 0,001** por documento retornado.
- **Webhooks:** primeiro envio **não tarifado**; **reenvios** consomem créditos.
- **Sandbox:** `sandbox: true` **não consome créditos**, apaga automaticamente, **sem auditoria**.

> Obs.: Valores variam por plano/condições comerciais.

---

## 3) Ferramentas e Integrações

### 3.1 Altair GraphQL (coleção do Autentique)
1. **Importe** a coleção oficial no Altair.  
2. Defina variáveis de ambiente (ex.: `{{endpointURL}}`) e **headers**:
   ```http
   Authorization: Bearer SUA_CHAVE
   ```
3. Use as queries/mutations de exemplo da coleção e **personalize campos**.

### 3.2 Ambiente de Testes (Sandbox)
- Ao **criar** um documento, passe `sandbox: true` em `document`.
- Documentos **de teste**:
  - Não consomem créditos; são **excluídos automaticamente**.
  - **Sem auditoria** e **sem validade** para transações reais.
  - Filtragem em consultas:
    - `showSandbox` → mistura reais + sandbox
    - `onlySandbox` → apenas sandbox

---

## 4) Webhooks

**Uso:** receber eventos sobre **documentos**, **assinaturas** e **membros**.

**Cadastro:** informe uma **URL HTTPS** no painel; eventos chegam via `POST` JSON com objeto `event` e **ID único**.

**Boas práticas de processamento:**
- **Responda 200** rapidamente (processamento pesado de forma assíncrona).
- Eventos podem ser **reenviados**; **dedupe** pelo ID.

**Eventos (exemplos):**
- `document.*` → `document.created`, `document.updated`, `document.deleted`, `document.finished`
- `signature.*` → `signature.created`, `signature.updated`, `signature.deleted`, `signature.viewed`, `signature.accepted`, `signature.rejected`, `signature.biometric_approved`, `signature.biometric_unapproved`, `signature.biometric_rejected`
- `member.*` → `member.created`, `member.deleted`

**Segurança:** valide a **assinatura HMAC** no cabeçalho para garantir origem.

---

## 5) Tratamento de Erros (GraphQL)

**Estrutura:** respostas podem trazer o campo `errors`.

**Comuns:**
- `Unauthorized.` → token ausente/invalidado.
- `Document not found.` / `Folder not found.` → ID inexistente.
- **Validações:** campos obrigatórios, e-mail inválido, arquivo inválido/tamanho excedido, data inválida, ordem de assinatura, **crédito insuficiente**.
- **Rate limit:** HTTP **429** “Too Many Attempts”.

---

## 6) Queries (exemplos práticos)

> Envie via `POST` para o endpoint GraphQL; **selecione apenas os campos necessários.**

### 6.1 Usuário Atual (`me`)
```graphql
query {
  me {
    id
    name
    email
    phone
    cpf
    cnpj
    birthday
    subscription {
      has_premium_features
      documents
      credits
    }
    organization {
      id
      uuid
      name
      cnpj
    }
  }
}
```

### 6.2 Documento por ID (`document`)
```graphql
query ($id: ID!) {
  document(id: $id) {
    id
    name
    refusable
    sortable
    created_at
    files {
      original { url reference }
      signed   { url reference }
    }
    signatures {
      public_id
      name
      email
      created_at
      action
      link
      user { id name }
    }
  }
}
```

### 6.3 Listar Documentos (paginado)
```graphql
query {
  documents(limit: 10, page: 1) {
    total
    data {
      id
      name
      refusable
      sortable
      created_at
      signatures { public_id name }
      files { original { url } }
    }
  }
}
```

> Extras:
> - `documentsByFolder(folder_id, limit, page)`
> - Filtros: `showSandbox`, `onlySandbox`

### 6.4 Organizações e Pastas
```graphql
query {
  organizations { id uuid name cnpj }
  organization  { id uuid name cnpj }
  folders(limit: 20, page: 1, type: ORGANIZATION) {
    id name slug context path children_counter created_at updated_at
  }
  emailTemplates(limit: 20, page: 1) {
    id name type
    email { text sender colors template }
  }
}
```

---

## 7) Mutations (fluxos principais)

### 7.1 Criar Documento (`createDocument`)
**Variáveis obrigatórias:**  
- `document: DocumentInput!`  
- `signers: [SignerInput!]!`  
- `file: Upload!`

```graphql
mutation ($document: DocumentInput!, $signers: [SignerInput!]!, $file: Upload!) {
  createDocument(document: $document, signers: $signers, file: $file) {
    id
    name
    signatures { public_id name email delivery_method action link }
  }
}
```

**`DocumentInput` — principais campos**
- `name` (string)
- `sandbox` (boolean) → `true` para testes
- `organization_id` (ID) / `folder_id` (ID)
- `message` (até 2000 chars)
- `reminder` (`DAILY` | `WEEKLY`)
- `sortable` (ordem obrigatória de assinaturas)
- `refusable` (permite recusa)

**Opções avançadas**
- `custom_footer`
- `qualified` (certificado digital)
- `new_signature_style` (exibe carimbo moderno; obrigatório em docs internacionais)
- `ignore_cpf`, `ignore_birthdate`
- `stop_on_rejected`
- `locale` (país/idioma/fuso/formato; fora do Brasil: SMS indisponível; `ignore_cpf` e `new_signature_style` automáticos)
- `deadline_at` (ISO 8601) — após expirar, não permite assinar
- `expiration { days_before notify_at }`
- `configs` (ex.: `notification_finished`, `notification_signed`, `signature_appearance`, `lock_user_data`, `pdfa`, etc.)

**`SignerInput` — por signatário**
- `email`, `name`
- `delivery_method` (`EMAIL` padrão | `WHATSAPP` | `SMS` | `LINK`) — pode combinar
- `action` (`SIGN`, `APPROVE`, `RECOGNIZE`, `SIGN_AS_A_WITNESS`, `ACKNOWLEDGE_RECEIPT`, `ENDORSE_IN_BLACK`, `ENDORSE_IN_WHITE`)
- `phone` (necessário p/ WhatsApp/SMS)
- `message` (opcional), `reminder` (por signatário)

**Posições de assinatura** (`positions`)
- `x`, `y` ∈ [0..1] (coordenadas relativas), `z` (nº da página)
- `type` (`SIGNATURE`, `NAME`, `INITIALS`, `DATE`, `CPF`)

**Verificações de segurança** (`security_verifications`)
- `type`: `SMS` | `MANUAL` | `UPLOAD` | `LIVE` | `PF_FACIAL`  
  > Apenas **um** entre `MANUAL`/`UPLOAD`/`LIVE`/`PF_FACIAL` por signatário.

**WhatsApp Flow**
- Passe `type: WHATSAPP_FLOW` e **anexe um `.md`** com o fluxo.  
- Assinatura ocorre **dentro da conversa**.  
- **Limitações:** sem verificação por SMS; sem definição de CPF; markdown suporta **títulos**, **listas**, **negrito/itálico**, **imagens**, **tabelas**.

---

### 7.2 Assinar Documento (`signDocument`)
```graphql
mutation {
  signDocument(id: "ID_DO_DOCUMENTO")
}
```
> Só é possível **assinar como o próprio signatário autenticado**.

---

### 7.3 Atualizar Documento (`updateDocument`)
```graphql
mutation ($input: UpdateDocumentInput!) {
  updateDocument(input: $input) {
    id
  }
}
```
**Campos usuais em `UpdateDocumentInput`:**  
`name`, `message`, `reminder`, `refusable`, `sortable`, `ignore_cpf`, `stop_on_rejected`, `new_signature_style`, `show_audit_page`, `expiration{...}`, `deadline_at`, `footer`, `cc`, `configs{...}`.

---

### 7.4 Remover Documento (`deleteDocument`)
- Remove o documento; **assinado** → vai para **lixeira**.  
- Para **bloquear novas assinaturas** sem deletar, ajuste `deadline_at`.

```graphql
mutation {
  deleteDocument(id: "ID_DOCUMENTO")
}
```

---

### 7.5 Transferir Documento (`transferDocument`)
```graphql
mutation {
  transferDocument(
    id: "ID_DOCUMENTO",
    organization_id: "ID_ORGANIZACAO",
    group_id: "ID_GRUPO"
  )
}
```
**Opcionais:** `current_group_id`, `context` (`USER` | `GROUP` | `ORGANIZATION`).

---

### 7.6 Gerenciar Signatários
**Adicionar (`createSigner`)**
```graphql
mutation ($document_id: ID!, $signer: SignerInput!) {
  createSigner(document_id: $document_id, signer: $signer) {
    public_id
    name
    email
    delivery_method
    action
    link
    created_at
  }
}
```

**Remover (`deleteSigner`)**
```graphql
mutation {
  deleteSigner(public_id: "ID_ASSINATURA", document_id: "ID_DOCUMENTO")
}
```

---

### 7.7 Pastas
**Criar (`createFolder`)**
```graphql
mutation {
  createFolder(folder: { name: "Contratos", type: ORGANIZATION }) {
    id
    name
  }
}
```
> Para pasta “normal”, **omita** `type`.

**Excluir (`deleteFolder`)**
```graphql
mutation { deleteFolder(id: "ID_PASTA") }
```

**Mover documento (`moveDocumentToFolder`)**
```graphql
mutation {
  moveDocumentToFolder(
    document_id: "ID_DOC",
    folder_id: "ID_PASTA",
    current_folder_id: "ID_PAI",    # opcional
    context: ORGANIZATION           # opcional
  )
}
```

---

### 7.8 Reenvio de Assinaturas (`resendSignatures`)
```graphql
mutation {
  resendSignatures(public_ids: ["ID1", "ID2"])
}
```
> Pode falhar com `too_many_resent_emails` se notificado recentemente.

---

### 7.9 Link curto da assinatura (`createLinkToSignature`)
```graphql
mutation {
  createLinkToSignature(public_id: "ID_ASSINATURA") {
    short_link
  }
}
```
> Compartilhe **apenas** com o destinatário; cada link é **único**.

---

### 7.10 Verificação biométrica
**Aprovar (`approveBiometric`)**
```graphql
mutation {
  approveBiometric(
    verification_id: "ID_VERIFICACAO",
    public_id: "ID_ASSINATURA"
  ) {
    public_id
    name
    email
    delivery_method
    user { id name email phone }
    verifications {
      id type verify_phone
      payload { url reference }
      user { images confidence }
      verified_at
      max_attempt
      logs_attempt
    }
  }
}
```

**Rejeitar (`rejectBiometric`)**
```graphql
mutation {
  rejectBiometric(
    verification_id: "ID_VERIFICACAO",
    public_id: "ID_ASSINATURA"
  ) {
    public_id
    name
    email
    delivery_method
    user { id name email phone }
    verifications {
      id type verify_phone
      payload { url reference }
      user { images confidence }
      verified_at
      max_attempt
      logs_attempt
    }
  }
}
```

---

## 8) Links Úteis (documentação oficial)

- Introdução: `https://docs.autentique.com.br/api`  
- Preços (API): `https://docs.autentique.com.br/api/precos-para-uso-via-api`  
- Sobre o GraphQL: `https://docs.autentique.com.br/api/sobre-o-graphql`  
- Altair: `https://docs.autentique.com.br/api/integracao/altair`  
- Sandbox/Testes: `https://docs.autentique.com.br/api/integracao/sandbox-testes`  
- Mensagens de erro: `https://docs.autentique.com.br/api/integracao/mensagens-de-erro`  
- Queries:
  - **Usuário atual:** `https://docs.autentique.com.br/api/queries/buscar-usuario-atual`
  - **Documentos:** `https://docs.autentique.com.br/api/queries/resgatando-documentos`
  - **Organizações:** `https://docs.autentique.com.br/api/queries/listar-organizacoes`
  - **Pastas:** `https://docs.autentique.com.br/api/queries/listando-pastas`
  - **Modelos de e-mail:** `https://docs.autentique.com.br/api/queries/listando-modelos-de-email`
- Mutations:
  - **Criar documento:** `https://docs.autentique.com.br/api/mutations/criando-um-documento`
  - **Papéis de signatários:** `https://docs.autentique.com.br/api/mutations/criando-um-documento/atribuindo-papeis-para-os-signatarios`
  - **WhatsApp Flow:** `https://docs.autentique.com.br/api/mutations/criando-um-documento/envio-de-documentos-com-whatsapp-flow`
  - **Assinar:** `https://docs.autentique.com.br/api/mutations/assinando-um-documento`
  - **Editar:** `https://docs.autentique.com.br/api/mutations/editando-um-documento`
  - **Remover:** `https://docs.autentique.com.br/api/mutations/removendo-um-documento`
  - **Transferir:** `https://docs.autentique.com.br/api/mutations/transferindo-um-documento`
  - **Adicionar signatário:** `https://docs.autentique.com.br/api/mutations/adicionar-signatario`
  - **Remover signatário:** `https://docs.autentique.com.br/api/mutations/remover-signatario`
  - **Criar pastas:** `https://docs.autentique.com.br/api/mutations/criando-pastas`
  - **Remover pastas:** `https://docs.autentique.com.br/api/mutations/removendo-pastas`
  - **Mover p/ pasta:** `https://docs.autentique.com.br/api/mutations/movendo-documento-para-pasta`
  - **Reenviar assinaturas:** `https://docs.autentique.com.br/api/mutations/reenviar-assinaturas`
  - **Link de assinatura:** `https://docs.autentique.com.br/api/mutations/criar-link-de-assinatura`
  - **Aprovar biometria:** `https://docs.autentique.com.br/api/mutations/aprovar-verificacao-biometrica-pendente`
  - **Rejeitar biometria:** `https://docs.autentique.com.br/api/mutations/rejeitar-verificacao-biometrica-pendente`

---

### Notas finais para RAG
- **Normalize** nomes de campos/enum em maiúsculas exatamente como na API.
- **Centralize** exemplos de queries/mutations reutilizáveis.
- **Etiquete** trechos por tema (ex.: `auth`, `webhooks`, `errors`, `queries.documents`, `mutations.createDocument`) para facilitar chunking e recall.
