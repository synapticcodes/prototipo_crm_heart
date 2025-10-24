# Implementation Plan - CRM Heart Etapa 02

## Task List

- [x] 1. Setup project structure and core infrastructure
  - Initialize Vite project with TypeScript and React
  - Configure Supabase client and environment variables
  - Set up basic routing with React Router
  - Create base layout components and authentication wrapper
  - _Requirements: 12.1, 12.2, 12.3_

- [ ] 2. Implement authentication and user management system
  - [x] 2.1 Configure Supabase Auth with custom hooks
    - Set up Supabase Auth configuration
    - Create useAuth hook for authentication state management
    - Implement login/logout functionality with proper error handling
    - _Requirements: 12.1, 12.2_
  
  - [x] 2.2 Implement role-based access control (RBAC)
    - Create custom access token hook in Supabase for role management
    - Implement ProtectedRoute component with role checking
    - Set up conditional navigation based on user roles
    - _Requirements: 12.2, 12.3_
  
  - [x] 2.3 Create team management interface (admin only)
    - Build team invitation system using Supabase Auth
    - Implement team member list with status tracking
    - Add IP geolocation collection on first login using IPData API
    - Create blacklist functionality for dismissed users
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 3. Set up database schema and Row Level Security
  - [x] 3.1 Create core database tables
    - Create leads_captura table with proper indexes
    - Create deals table with all required fields and constraints
    - Create equipe table linked to auth.users
    - Set up foreign key relationships and constraints
    - _Requirements: 1.2, 2.1, 5.2_
  
  - [x] 3.2 Implement Row Level Security policies
    - Create RLS policies for leads_captura (user can only see own leads)
    - Create RLS policies for deals (user can only see own deals)
    - Create RLS policies for equipe (admin can see all, users see own)
    - Test RLS policies with different user roles
    - _Requirements: 1.2, 2.1, 5.1, 12.3_
  
  - [x] 3.3 Create integration and logging tables
    - Create instancias table for WhatsApp instances
    - Create ais table for AI entities configuration
    - Create contratos table for contract management
    - Create metricas_ais, consultas, logs_master tables
    - Set up proper indexes for performance
    - _Requirements: 7.1, 8.1, 13.3, 6.5_

- [ ] 4. Build leads management kanban interface
  - [x] 4.1 Create kanban board component
    - Build draggable kanban board with 4 columns (Leads novos, Em atendimento, Descartados, Convertidos)
    - Implement drag and drop functionality using react-beautiful-dnd
    - Create LeadCard component with lead information display
    - Add real-time updates using Supabase subscriptions
    - _Requirements: 1.1, 1.3_
  
  - [x] 4.2 Implement lead filtering and search
    - Create search functionality to filter leads by name
    - Implement date filtering with presets (Hoje, Esta semana, Este mês, etc.)
    - Add search highlighting in kanban cards
    - Ensure filters work with RLS (only show user's leads)
    - _Requirements: 1.6, 1.7, 1.2_
  
  - [x] 4.3 Add lead status management
    - Implement lead conversion to deals (clone data to deals table)
    - Create discard modal with 8 predefined reasons
    - Update lead_status in leads_captura table on drag/drop
    - Add proper error handling and success notifications
    - _Requirements: 1.4, 1.5, 1.3_

- [ ] 5. Implement deals management system
  - [x] 5.1 Create deals kanban interface
    - Build deals kanban with 4 columns (Negócios novos, Contrato enviado, Contrato assinado, Contrato rejeitado)
    - Create DealCard component with deal summary information
    - Implement drag and drop for deal status updates
    - Add real-time synchronization with database
    - _Requirements: 2.1, 2.2_
  
  - [x] 5.2 Build comprehensive deal form
    - Create modal/side panel for deal details editing
    - Implement input masks for CPF (000.000.000-00) and CEP (00000-000)
    - Add form validation for all required fields
    - Create service selection dropdown from services table
    - Implement automatic payment calculation based on installments
    - _Requirements: 2.2, 2.3, 2.4, 2.5_
  
  - [x] 5.3 Implement document upload system
    - Set up Supabase Storage buckets (arquivos_deals, audios_deals)
    - Create file upload components with progress indicators
    - Implement file type validation and size limits
    - Store file URLs in deal record fields
    - Add file preview and download functionality
    - _Requirements: 2.6_

- [x] 6. Create services management (admin only)
  - [x] 6.1 Build services CRUD interface
    - Create services list view with all service information
    - Implement create service modal with form validation
    - Add edit and delete functionality for existing services
    - Link services to contract templates for automatic selection
    - Ensure proper admin-only access control
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 7. Implement contract management system
  - [x] 7.1 Create contract template management (admin only)
    - Build template upload interface accepting DOCX/PDF files
    - Implement variable definition system for {{variavel}} format
    - Create template-variable association management
    - Add template preview functionality
    - Ensure admin-only access with proper UI hiding
    - _Requirements: 4.1, 4.2, 4.3, 4.6_
  
  - [x] 7.2 Build contract generation system
    - Create contract generation interface in deals modal
    - Implement variable substitution engine for templates
    - Generate DOCX/PDF files compatible with Autentique
    - Add contract preview with editing capabilities
    - Create contract sending options (WhatsApp, Email, SMS, Link)
    - _Requirements: 4.4, 4.5, 2.7, 2.8_

- [x] 8. Integrate Autentique API for digital contracts
  - [x] 8.1 Set up Autentique integration
    - Create Edge Function for Autentique API communication
    - Implement document creation via POST /api/v2/documents
    - Set up signatories configuration with deal data
    - Configure delivery methods (email, SMS, WhatsApp, link)
    - Store document_id in contratos table
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_
  
  - [x] 8.2 Implement webhook handling for contract status
    - Create webhook endpoint for Autentique status updates
    - Handle document.signed, document.rejected, document.viewed events
    - Update contrato_status in database based on webhook events
    - Download signed PDF and store in contratos_assinados bucket
    - Update deal_copia_contrato_assinado field in deals table
    - _Requirements: 13.6, 13.7, 13.8, 13.9, 13.10_
  
  - [x] 8.3 Create contract tracking interface
    - Build contract list view filtered by vendedor_responsavel
    - Display contract status, deal info, and timestamps
    - Add filtering by status and date period
    - Implement contract download functionality
    - Add error handling and user notifications
    - _Requirements: 6.1.1, 6.1.2, 6.1.6, 13.11_

- [x] 9. Build WhatsApp integration with Evolution API
  - [x] 9.1 Create instances management interface (admin only)
    - Build instances dashboard with status cards (Total, Conectadas, Aguardando, Desconectadas)
    - Implement instance creation modal with naming
    - Create QR code generation and display using Evolution API
    - Add instance deletion functionality
    - Implement AI entity linking to instances
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.7, 7.8_
  
  - [x] 9.2 Set up Evolution API integration
    - Create Edge Functions for Evolution API communication
    - Implement instance connection and status monitoring
    - Set up webhook handling for instance events
    - Create notification system for disconnected instances via NTFY
    - Store instance data in instancias table
    - _Requirements: 7.5, 7.6_

- [x] 10. Implement AI integration with Dify
  - [x] 10.1 Create AI entities management (admin only)
    - Build AI entities interface for Dify agent selection
    - Implement entity creation and configuration
    - Create metrics display (leads atendidos, contactados, transferidos, descartados)
    - Set up AI entity linking to WhatsApp instances
    - Add entity activation/deactivation controls
    - _Requirements: 8.1, 8.2, 8.3, 8.7_
  
  - [x] 10.2 Build remarketing system
    - Create remarketing configuration interface
    - Implement variable substitution for messages using leads_captura and deals data
    - Set up delayed message sending for unqualified leads
    - Support multiple media types (text, audio, image) via Evolution API
    - Track remarketing metrics in metricas_ais table
    - _Requirements: 8.6, 8.7, 8.8_
  
  - [x] 10.3 Implement AI metrics and logging
    - Create AI activity logging system in metricas_ais table
    - Update lead_status based on AI interaction results
    - Build metrics dashboard for AI performance
    - Implement real-time metrics updates
    - _Requirements: 8.4, 8.5_

- [x] 11. Create objection breaker chat interface
  - [x] 11.1 Build chat-style interface
    - Create ChatGPT-style UI for objection handling
    - Implement lead selection with autocomplete (restricted to user's leads)
    - Fetch conversation context from external Supabase via lead ID
    - Create message input and response display components
    - _Requirements: 9.1, 9.2, 9.3_
  
  - [x] 11.2 Integrate with Dify for objection handling
    - Set up webhook integration with Dify for objection processing
    - Implement response quality voting system (SIM/NÃO)
    - Store interactions in quebrador_obj table
    - Send feedback to Dify for AI training
    - Add 24-hour session availability in UI
    - _Requirements: 9.4, 9.5, 9.6, 9.7_

- [x] 12. Build mass dispatch system
  - [x] 12.1 Create campaign configuration interface
    - Build segmentation options (status/time, CSV upload, manual input)
    - Create campaign naming and instance selection
    - Implement message funnel configuration (order, content, timing)
    - Add support for multiple media types (message, audio, image)
    - Ensure user can only select own leads/deals
    - _Requirements: 10.1, 10.2, 10.3, 10.8_
  
  - [x] 12.2 Implement variable substitution for campaigns
    - Create variable selection interface for leads_captura and deals columns
    - Implement real-time variable substitution preview
    - Process variables during message sending
    - Support all available template variables
    - _Requirements: 10.4, 10.5_
  
  - [x] 12.3 Execute campaigns and logging
    - Implement campaign execution via Evolution API
    - Create scheduling system for delayed sending
    - Log all dispatches in disparos_em_massa table
    - Add campaign progress tracking and status updates
    - _Requirements: 10.6, 10.7_

- [x] 13. Implement CPF consultation system
  - [x] 13.1 Create CPF lookup interface
    - Build CPF consultation form with input mask (000.000.000-00)
    - Implement form validation and submission
    - Create results display interface
    - Add error handling with "CPF não encontrado" toast
    - _Requirements: 6.1, 6.4_
  
  - [x] 13.2 Integrate with n8n webhook
    - Set up webhook integration with n8n for CPF consultation
    - Implement request/response handling
    - Store consultation logs in consultas table
    - Add proper error handling and user feedback
    - _Requirements: 6.2, 6.3, 6.5_

- [x] 14. Build metrics and dashboard system
  - [x] 14.1 Create real-time metrics cards
    - Build metrics cards for Leads section (Total hoje, Novos hoje, Descartados hoje, Convertidos hoje)
    - Create metrics cards for Negócios section (Contratos gerados, enviados, assinados, rejeitados)
    - Add admin-only metrics for Instâncias (Total, Conectadas, Aguardando, Desconectadas)
    - Implement real-time updates using Supabase subscriptions
    - _Requirements: 11.1, 11.2, 11.3, 11.5_
  
  - [x] 14.2 Implement metrics calculation logic
    - Create database functions for metrics calculation
    - Use created_at for totals/new counts and updated_at for status changes
    - Ensure metrics respect RLS (users see only own data)
    - Add caching for performance optimization
    - _Requirements: 11.4_

- [x] 15. Set up external integrations and edge functions
  - [x] 15.1 Create lead synchronization from CRM Tracker
    - Build Edge Function to receive leads from CRM Tracker
    - Implement data validation and insertion into leads_captura
    - Set up proper error handling and logging
    - Add webhook authentication and security
    - _Requirements: 14.1_
  
  - [x] 15.2 Implement notification systems
    - Create NTFY integration for instance disconnection alerts
    - Set up conversation replication to external Supabase for RAG
    - Implement IPData integration for geolocation collection
    - Add comprehensive logging in logs_master table
    - _Requirements: 14.2, 14.3, 14.5, 12.1, 12.5_

- [x] 16. Implement comprehensive testing and security
  - [x] 16.1 Add input validation and security measures
    - Implement comprehensive form validation on frontend
    - Add server-side validation in Edge Functions
    - Set up rate limiting for API endpoints
    - Implement CORS configuration for security
    - _Requirements: 12.4, 12.5_
  
  - [x] 16.2 Create error handling and logging
    - Implement comprehensive error handling throughout application
    - Set up structured logging for debugging and monitoring
    - Create user-friendly error messages and notifications
    - Add audit trail logging for all user actions
    - _Requirements: 12.5_

- [x] 17. Final integration testing and deployment preparation
  - [x] 17.1 End-to-end testing
    - Test complete lead-to-deal conversion flow
    - Verify contract generation and Autentique integration
    - Test WhatsApp integration and AI functionality
    - Validate all user roles and permissions
    - _Requirements: All requirements_
  
  - [x] 17.2 Performance optimization and deployment
    - Optimize database queries and add necessary indexes
    - Implement caching strategies for better performance
    - Set up monitoring and alerting systems
    - Prepare production deployment configuration
    - _Requirements: All requirements_
