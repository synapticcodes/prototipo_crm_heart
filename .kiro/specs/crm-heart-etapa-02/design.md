# Design Document - CRM Heart Etapa 02

## Overview

O CRM Heart Etapa 02 é um sistema de gestão de relacionamento com clientes construído com arquitetura moderna e escalável. O sistema utiliza Supabase como backend principal, integrando-se com múltiplos serviços externos para fornecer funcionalidades avançadas de automação, IA e assinatura digital.

### Principais Características Técnicas

- **Frontend**: Aplicação SPA construída com Vite + React/Vue
- **Backend**: Supabase (PostgreSQL + Auth + Storage + Edge Functions)
- **Integrações**: Evolution API (WhatsApp), Dify (IA), Autentique (Contratos), IPData (Geolocalização), n8n (Automações)
- **Arquitetura**: Serverless com edge functions para integrações
- **Segurança**: Row Level Security (RLS) + Role-based access control

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Frontend (Vite)"
        UI[React/Vue SPA]
        Auth[Auth Components]
        Kanban[Kanban Interface]
        Forms[Forms & Modals]
    end
    
    subgraph "Supabase Backend"
        DB[(PostgreSQL)]
        AuthSvc[Auth Service]
        Storage[Storage Buckets]
        EdgeFn[Edge Functions]
    end
    
    subgraph "External Services"
        Evolution[Evolution API]
        Dify[Dify AI]
        Autentique[Autentique API]
        IPData[IPData API]
        N8N[n8n Webhooks]
        NTFY[NTFY Notifications]
    end
    
    subgraph "CRM Tracker"
        Tracker[(Leads Source)]
    end
    
    UI --> AuthSvc
    UI --> DB
    UI --> Storage
    
    EdgeFn --> Evolution
    EdgeFn --> Dify
    EdgeFn --> Autentique
    EdgeFn --> IPData
    EdgeFn --> N8N
    EdgeFn --> NTFY
    
    Tracker --> EdgeFn
    EdgeFn --> DB
```

### Data Flow Architecture

1. **Lead Capture Flow**: CRM Tracker → Edge Functions → leads_captura table
2. **Lead Management Flow**: Frontend → Supabase RLS → Database operations
3. **Contract Generation Flow**: Frontend → Edge Functions → Autentique API → Storage
4. **WhatsApp Integration Flow**: Frontend → Edge Functions → Evolution API
5. **AI Integration Flow**: Frontend → Edge Functions → Dify API

## Components and Interfaces

### Frontend Components

#### Core Layout Components
- **AppLayout**: Main application shell with navigation and role-based menu
- **Sidebar**: Navigation menu with conditional rendering based on user role
- **Header**: Top bar with user info, notifications, and metrics cards
- **ProtectedRoute**: Route wrapper for role-based access control

#### Feature Components

##### Leads Management
- **LeadsKanban**: Drag-and-drop kanban board with 4 columns
- **LeadCard**: Individual lead card with basic info and actions
- **LeadFilters**: Search and date filtering components
- **DiscardModal**: Modal for selecting discard reasons

##### Deals Management
- **DealsKanban**: Kanban for deal pipeline management
- **DealModal**: Comprehensive form for deal details
- **ContractGenerator**: Template-based contract generation interface
- **DocumentUploader**: File upload component for deal documents

##### Admin Components
- **ServicesManager**: CRUD interface for services management
- **ContractsManager**: Template upload and variable management
- **TeamManager**: Team invitation and management interface
- **InstancesManager**: WhatsApp instances management with QR codes
- **AIsManager**: AI entities configuration and metrics

##### Utility Components
- **CPFConsultation**: CPF lookup form with n8n integration
- **ObjectionBreaker**: Chat-style interface for AI-powered objection handling
- **MassDispatch**: Campaign creation and management interface
- **MetricsCards**: Real-time metrics display components

### Backend Components

#### Database Schema

##### Core Tables

**leads_captura** (Synchronized from CRM Tracker)
```sql
CREATE TABLE leads_captura (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_first_name TEXT,
    lead_last_name TEXT,
    lead_phone TEXT,
    lead_email TEXT,
    lead_status TEXT,
    motivo_descarte TEXT,
    vendedor_responsavel UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**deals**
```sql
CREATE TABLE deals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    deal_first_name TEXT,
    deal_last_name TEXT,
    deal_full_name TEXT,
    deal_phone TEXT,
    deal_email TEXT,
    deal_status TEXT,
    deal_cpf TEXT,
    deal_rg TEXT,
    deal_rua TEXT,
    deal_numero TEXT,
    deal_bairro TEXT,
    deal_cidade TEXT,
    deal_estado TEXT,
    deal_cep TEXT,
    deal_servico TEXT,
    deal_valor_contrato DECIMAL,
    deal_forma_pagamento TEXT,
    deal_parcelas INTEGER,
    parcelas_datas JSONB,
    deal_documento_frente TEXT,
    deal_documento_verso TEXT,
    deal_audio TEXT,
    deal_copia_contrato_assinado TEXT,
    deal_comprovante_residencia TEXT,
    vendedor_responsavel UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**equipe**
```sql
CREATE TABLE equipe (
    id UUID PRIMARY KEY REFERENCES auth.users(id),
    user_name TEXT,
    user_email TEXT,
    role TEXT CHECK (role IN ('admin', 'vendedor')),
    ip_address INET,
    geolocation JSONB,
    status TEXT DEFAULT 'offline',
    last_activity TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

##### Integration Tables

**instancias**
```sql
CREATE TABLE instancias (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome TEXT NOT NULL,
    instance_id TEXT UNIQUE,
    status TEXT DEFAULT 'aguardando',
    qr_code TEXT,
    whatsapp_number TEXT,
    ai_entidade UUID REFERENCES ais(id),
    webhook_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**ais**
```sql
CREATE TABLE ais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entidade TEXT NOT NULL,
    provider TEXT DEFAULT 'dify',
    config_json JSONB,
    webhook_url TEXT,
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**contratos**
```sql
CREATE TABLE contratos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    deal_name TEXT,
    deal_phone TEXT,
    deal_email TEXT,
    vendedor_responsavel UUID REFERENCES auth.users(id),
    contrato_template TEXT,
    contrato_nome TEXT,
    contrato_metodo TEXT,
    contrato_status TEXT DEFAULT 'rascunho',
    contrato_copia TEXT,
    document_id_autentique TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

##### Metrics and Logging Tables

**metricas_ais**
```sql
CREATE TABLE metricas_ais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entidade UUID REFERENCES ais(id),
    lead_id UUID REFERENCES leads_captura(id),
    acao TEXT,
    atendido_em TIMESTAMPTZ,
    lead_scoring INTEGER,
    motivo_desqualificacao TEXT,
    remarketing_enviado BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**consultas**
```sql
CREATE TABLE consultas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    search_cpf TEXT,
    response_data JSONB,
    search_status TEXT,
    error_message TEXT,
    usuario_que_consultou UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**logs_master**
```sql
CREATE TABLE logs_master (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    user_name TEXT,
    user_email TEXT,
    action TEXT,
    details JSONB,
    stage TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### Storage Buckets

**arquivos_deals**: Documentos dos negócios (frente/verso documentos, comprovantes)
**audios_deals**: Áudios relacionados aos negócios
**contratos_assinados**: PDFs de contratos assinados via Autentique
**contract_templates**: Templates de contratos para upload pelos admins

#### Edge Functions

##### Authentication & Security Functions
- **auth-hooks**: Custom access token hooks para RBAC
- **ip-geolocation**: Coleta de dados de geolocalização no primeiro login
- **blacklist-check**: Verificação de IPs na blacklist

##### Integration Functions
- **evolution-webhook**: Webhook handler para eventos do WhatsApp
- **autentique-webhook**: Webhook handler para status de contratos
- **dify-integration**: Integração com agentes de IA do Dify
- **n8n-cpf-consultation**: Integração para consulta de CPF
- **ntfy-notifications**: Envio de notificações via NTFY

##### Business Logic Functions
- **lead-sync**: Sincronização de leads do CRM Tracker
- **contract-generator**: Geração de contratos com templates
- **mass-dispatch**: Processamento de disparos em massa
- **metrics-calculator**: Cálculo de métricas em tempo real

## Data Models

### User Roles and Permissions

#### Role Definitions
- **admin**: Acesso completo a todas as funcionalidades
- **vendedor**: Acesso limitado às próprias leads/deals e funcionalidades básicas

#### Permission Matrix
| Funcionalidade | Admin | Vendedor |
|----------------|-------|----------|
| Leads (próprios) | ✅ | ✅ |
| Leads (todos) | ✅ | ❌ |
| Negócios (próprios) | ✅ | ✅ |
| Negócios (todos) | ✅ | ❌ |
| Serviços | ✅ | ❌ |
| Contratos (templates) | ✅ | ❌ |
| Equipe | ✅ | ❌ |
| Instâncias WhatsApp | ✅ | ❌ |
| AIs | ✅ | ❌ |
| Consulta CPF | ✅ | ✅ |
| Quebrador Objeções | ✅ | ✅ |
| Disparos em Massa | ✅ | ✅ |

### Data Relationships

```mermaid
erDiagram
    auth_users ||--o{ leads_captura : "vendedor_responsavel"
    auth_users ||--o{ deals : "vendedor_responsavel"
    auth_users ||--|| equipe : "id"
    auth_users ||--o{ contratos : "vendedor_responsavel"
    
    leads_captura ||--o| deals : "converted_to"
    deals ||--o{ contratos : "deal_reference"
    
    ais ||--o{ instancias : "ai_entidade"
    ais ||--o{ metricas_ais : "entidade"
    
    leads_captura ||--o{ metricas_ais : "lead_id"
    
    auth_users ||--o{ consultas : "user_id"
    auth_users ||--o{ logs_master : "user_id"
```

### Variable System for Templates

#### Template Variables Format
Templates utilizam o formato `{{variavel}}` para substituição dinâmica.

#### Available Variables
**From leads_captura:**
- `{{lead_first_name}}`
- `{{lead_last_name}}`
- `{{lead_phone}}`
- `{{lead_email}}`

**From deals:**
- `{{deal_full_name}}`
- `{{deal_cpf}}`
- `{{deal_rg}}`
- `{{deal_phone}}`
- `{{deal_email}}`
- `{{deal_rua}}`
- `{{deal_numero}}`
- `{{deal_bairro}}`
- `{{deal_cidade}}`
- `{{deal_estado}}`
- `{{deal_cep}}`
- `{{deal_valor_contrato}}`
- `{{deal_forma_pagamento}}`
- `{{deal_parcelas}}`

## Error Handling

### Frontend Error Handling
- **Network Errors**: Retry mechanism with exponential backoff
- **Validation Errors**: Real-time form validation with user-friendly messages
- **Permission Errors**: Graceful degradation with appropriate UI feedback
- **Toast Notifications**: Consistent error and success messaging

### Backend Error Handling
- **Database Errors**: Proper error logging and user-friendly responses
- **Integration Failures**: Fallback mechanisms and retry logic
- **Webhook Failures**: Dead letter queues and manual retry options
- **Rate Limiting**: Proper HTTP status codes and retry headers

### Logging Strategy
- **Application Logs**: Structured logging with correlation IDs
- **Audit Logs**: All user actions logged in logs_master table
- **Integration Logs**: Detailed logging of external API calls
- **Error Tracking**: Integration with error monitoring service

## Testing Strategy

### Unit Testing
- **Frontend Components**: Jest + React Testing Library
- **Edge Functions**: Deno test framework
- **Database Functions**: pgTAP for PostgreSQL testing

### Integration Testing
- **API Endpoints**: Automated testing of all CRUD operations
- **Webhook Handlers**: Mock external services for testing
- **Authentication Flow**: Complete auth flow testing

### End-to-End Testing
- **User Workflows**: Critical path testing with Playwright
- **Cross-browser Testing**: Ensure compatibility across browsers
- **Mobile Responsiveness**: Testing on various device sizes

### Performance Testing
- **Load Testing**: Database and API performance under load
- **Frontend Performance**: Bundle size and rendering performance
- **Real-time Features**: WebSocket connection stability

## Security Considerations

### Authentication & Authorization
- **JWT Tokens**: Secure token handling with proper expiration
- **Row Level Security**: Database-level access control
- **Role-based Access**: Granular permission system
- **Session Management**: Secure session handling and cleanup

### Data Protection
- **Encryption**: Sensitive data encryption at rest and in transit
- **PII Handling**: Proper handling of personally identifiable information
- **LGPD Compliance**: Brazilian data protection law compliance
- **Audit Trail**: Complete audit trail for compliance

### API Security
- **Rate Limiting**: Prevent abuse with proper rate limiting
- **Input Validation**: Comprehensive input sanitization
- **CORS Configuration**: Proper cross-origin resource sharing setup
- **Webhook Security**: Signature verification for incoming webhooks

### Infrastructure Security
- **Environment Variables**: Secure secret management
- **Database Security**: Proper database access controls
- **Network Security**: Secure communication channels
- **Backup Strategy**: Regular backups with encryption