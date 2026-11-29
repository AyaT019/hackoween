export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agent_explanations: {
        Row: {
          agent_run_id: string
          conflicting_values: string | null
          created_at: string
          documents: Json
          explanation: string | null
          finding_id: string | null
          id: string
          investigation_id: string
          limitations: string | null
          next_action: string | null
          policy_citations: Json
          reasoning: string | null
          rule: string | null
          what_detected: string | null
        }
        Insert: {
          agent_run_id: string
          conflicting_values?: string | null
          created_at?: string
          documents?: Json
          explanation?: string | null
          finding_id?: string | null
          id?: string
          investigation_id: string
          limitations?: string | null
          next_action?: string | null
          policy_citations?: Json
          reasoning?: string | null
          rule?: string | null
          what_detected?: string | null
        }
        Update: {
          agent_run_id?: string
          conflicting_values?: string | null
          created_at?: string
          documents?: Json
          explanation?: string | null
          finding_id?: string | null
          id?: string
          investigation_id?: string
          limitations?: string | null
          next_action?: string | null
          policy_citations?: Json
          reasoning?: string | null
          rule?: string | null
          what_detected?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_explanations_agent_run_id_fkey"
            columns: ["agent_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_explanations_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "verification_findings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_explanations_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_runs: {
        Row: {
          agent: string
          attempt: number
          created_at: string
          duration_ms: number | null
          error: string | null
          finished_at: string | null
          id: string
          input_refs: Json
          instruction_version: string | null
          investigation_id: string
          model: string | null
          output: Json | null
          retry_of: string | null
          run_id: string
          started_at: string | null
          status: string
        }
        Insert: {
          agent: string
          attempt?: number
          created_at?: string
          duration_ms?: number | null
          error?: string | null
          finished_at?: string | null
          id?: string
          input_refs?: Json
          instruction_version?: string | null
          investigation_id: string
          model?: string | null
          output?: Json | null
          retry_of?: string | null
          run_id: string
          started_at?: string | null
          status?: string
        }
        Update: {
          agent?: string
          attempt?: number
          created_at?: string
          duration_ms?: number | null
          error?: string | null
          finished_at?: string | null
          id?: string
          input_refs?: Json
          instruction_version?: string | null
          investigation_id?: string
          model?: string | null
          output?: Json | null
          retry_of?: string | null
          run_id?: string
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_retry_of_fkey"
            columns: ["retry_of"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          actor_id: string | null
          created_at: string
          details: Json
          event_type: string
          id: string
          investigation_id: string | null
          is_medical: boolean
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: Json
          event_type: string
          id?: string
          investigation_id?: string | null
          is_medical?: boolean
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: Json
          event_type?: string
          id?: string
          investigation_id?: string | null
          is_medical?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      borrowers: {
        Row: {
          borrower_reference: string | null
          date_of_birth: string | null
          full_name: string
          id: string
          id_number: string | null
          investigation_id: string
        }
        Insert: {
          borrower_reference?: string | null
          date_of_birth?: string | null
          full_name: string
          id?: string
          id_number?: string | null
          investigation_id: string
        }
        Update: {
          borrower_reference?: string | null
          date_of_birth?: string | null
          full_name?: string
          id?: string
          id_number?: string | null
          investigation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "borrowers_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: true
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      document_replacements: {
        Row: {
          affected_checks: Json
          created_at: string
          id: string
          investigation_id: string
          new_document_id: string
          new_file: string | null
          original_document_id: string
          original_file: string | null
          reason: string
          replaced_by_user: string
        }
        Insert: {
          affected_checks?: Json
          created_at?: string
          id?: string
          investigation_id: string
          new_document_id: string
          new_file?: string | null
          original_document_id: string
          original_file?: string | null
          reason: string
          replaced_by_user: string
        }
        Update: {
          affected_checks?: Json
          created_at?: string
          id?: string
          investigation_id?: string
          new_document_id?: string
          new_file?: string | null
          original_document_id?: string
          original_file?: string | null
          reason?: string
          replaced_by_user?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_replacements_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_replacements_new_document_id_fkey"
            columns: ["new_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_replacements_original_document_id_fkey"
            columns: ["original_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          analysis: Json
          attempts: number
          classification_confidence: number | null
          classification_corrected_by: string | null
          classified_type: string | null
          created_at: string
          declared_category: string | null
          error: string | null
          file_name: string
          id: string
          investigation_id: string
          is_medical: boolean
          mime_type: string | null
          page_count: number | null
          previous_version_id: string | null
          processed_at: string | null
          processed_sha256: string | null
          processing_mode: string | null
          processing_token: string | null
          replaced_by: string | null
          sha256: string | null
          side: string
          size_bytes: number | null
          status: string
          storage_path: string | null
          uploaded_by: string | null
          version: number
        }
        Insert: {
          analysis?: Json
          attempts?: number
          classification_confidence?: number | null
          classification_corrected_by?: string | null
          classified_type?: string | null
          created_at?: string
          declared_category?: string | null
          error?: string | null
          file_name: string
          id?: string
          investigation_id: string
          is_medical?: boolean
          mime_type?: string | null
          page_count?: number | null
          previous_version_id?: string | null
          processed_at?: string | null
          processed_sha256?: string | null
          processing_mode?: string | null
          processing_token?: string | null
          replaced_by?: string | null
          sha256?: string | null
          side: string
          size_bytes?: number | null
          status?: string
          storage_path?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Update: {
          analysis?: Json
          attempts?: number
          classification_confidence?: number | null
          classification_corrected_by?: string | null
          classified_type?: string | null
          created_at?: string
          declared_category?: string | null
          error?: string | null
          file_name?: string
          id?: string
          investigation_id?: string
          is_medical?: boolean
          mime_type?: string | null
          page_count?: number | null
          previous_version_id?: string | null
          processed_at?: string | null
          processed_sha256?: string | null
          processing_mode?: string | null
          processing_token?: string | null
          replaced_by?: string | null
          sha256?: string | null
          side?: string
          size_bytes?: number | null
          status?: string
          storage_path?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "documents_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_previous_version_id_fkey"
            columns: ["previous_version_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      extracted_fields: {
        Row: {
          confidence: number | null
          created_at: string
          document_id: string | null
          field_group: string
          field_key: string
          history: Json
          id: string
          investigation_id: string
          is_medical: boolean
          original_value: string | null
          page: number | null
          source: string
          superseded: boolean
          updated_at: string
          value: string | null
          verification_status: string
        }
        Insert: {
          confidence?: number | null
          created_at?: string
          document_id?: string | null
          field_group?: string
          field_key: string
          history?: Json
          id?: string
          investigation_id: string
          is_medical?: boolean
          original_value?: string | null
          page?: number | null
          source?: string
          superseded?: boolean
          updated_at?: string
          value?: string | null
          verification_status?: string
        }
        Update: {
          confidence?: number | null
          created_at?: string
          document_id?: string | null
          field_group?: string
          field_key?: string
          history?: Json
          id?: string
          investigation_id?: string
          is_medical?: boolean
          original_value?: string | null
          page?: number | null
          source?: string
          superseded?: boolean
          updated_at?: string
          value?: string | null
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "extracted_fields_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extracted_fields_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      finding_resolutions: {
        Row: {
          action: string
          created_at: string
          finding_id: string
          id: string
          investigation_id: string
          reason: string
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          finding_id: string
          id?: string
          investigation_id: string
          reason: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          finding_id?: string
          id?: string
          investigation_id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "finding_resolutions_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "verification_findings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finding_resolutions_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      health_declarations: {
        Row: {
          conditions_declared: boolean | null
          created_at: string
          declaration: string | null
          id: string
          investigation_id: string
        }
        Insert: {
          conditions_declared?: boolean | null
          created_at?: string
          declaration?: string | null
          id?: string
          investigation_id: string
        }
        Update: {
          conditions_declared?: boolean | null
          created_at?: string
          declaration?: string | null
          id?: string
          investigation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_declarations_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: true
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      insurance_applications: {
        Row: {
          coverage_end: string | null
          coverage_start: string | null
          id: string
          insured_amount: number | null
          investigation_id: string
          occupation: string | null
          policy_number: string | null
          premium_amount: number | null
          premium_frequency: string | null
          product: string | null
          provider: string | null
        }
        Insert: {
          coverage_end?: string | null
          coverage_start?: string | null
          id?: string
          insured_amount?: number | null
          investigation_id: string
          occupation?: string | null
          policy_number?: string | null
          premium_amount?: number | null
          premium_frequency?: string | null
          product?: string | null
          provider?: string | null
        }
        Update: {
          coverage_end?: string | null
          coverage_start?: string | null
          id?: string
          insured_amount?: number | null
          investigation_id?: string
          occupation?: string | null
          policy_number?: string | null
          premium_amount?: number | null
          premium_frequency?: string | null
          product?: string | null
          provider?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insurance_applications_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: true
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      investigation_assignments: {
        Row: {
          assigned_by: string | null
          assigned_to: string | null
          created_at: string
          id: string
          investigation_id: string
          previous_assignee: string | null
        }
        Insert: {
          assigned_by?: string | null
          assigned_to?: string | null
          created_at?: string
          id?: string
          investigation_id: string
          previous_assignee?: string | null
        }
        Update: {
          assigned_by?: string | null
          assigned_to?: string | null
          created_at?: string
          id?: string
          investigation_id?: string
          previous_assignee?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "investigation_assignments_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      investigation_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          investigation_id: string
          kind: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          investigation_id: string
          kind?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          investigation_id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "investigation_notes_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      investigation_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          field: string
          from_value: string | null
          id: string
          investigation_id: string
          to_value: string | null
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          field: string
          from_value?: string | null
          id?: string
          investigation_id: string
          to_value?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          field?: string
          from_value?: string | null
          id?: string
          investigation_id?: string
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "investigation_status_history_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      investigations: {
        Row: {
          active_run_id: string | null
          analysis_status: string
          assigned_to: string | null
          awaiting_external_docs: boolean
          bank_org_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          due_at: string | null
          escalation_level: number
          final_resolution: string | null
          id: string
          insurer_org_id: string
          is_demo: boolean
          jurisdiction: string | null
          last_analysis_at: string | null
          policy_as_of: string | null
          priority: string
          reference: string
          status: string
          team_id: string | null
          updated_at: string
        }
        Insert: {
          active_run_id?: string | null
          analysis_status?: string
          assigned_to?: string | null
          awaiting_external_docs?: boolean
          bank_org_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          escalation_level?: number
          final_resolution?: string | null
          id?: string
          insurer_org_id: string
          is_demo?: boolean
          jurisdiction?: string | null
          last_analysis_at?: string | null
          policy_as_of?: string | null
          priority?: string
          reference?: string
          status?: string
          team_id?: string | null
          updated_at?: string
        }
        Update: {
          active_run_id?: string | null
          analysis_status?: string
          assigned_to?: string | null
          awaiting_external_docs?: boolean
          bank_org_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          escalation_level?: number
          final_resolution?: string | null
          id?: string
          insurer_org_id?: string
          is_demo?: boolean
          jurisdiction?: string | null
          last_analysis_at?: string | null
          policy_as_of?: string | null
          priority?: string
          reference?: string
          status?: string
          team_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "investigations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investigations_bank_org_id_fkey"
            columns: ["bank_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investigations_insurer_org_id_fkey"
            columns: ["insurer_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investigations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_chunks: {
        Row: {
          content: string
          content_hash: string
          created_at: string
          document_id: string
          embedding: string
          id: string
          ordinal: number
          page: number | null
          page_end: number | null
          section: string
        }
        Insert: {
          content: string
          content_hash: string
          created_at?: string
          document_id: string
          embedding: string
          id?: string
          ordinal: number
          page?: number | null
          page_end?: number | null
          section: string
        }
        Update: {
          content?: string
          content_hash?: string
          created_at?: string
          document_id?: string
          embedding?: string
          id?: string
          ordinal?: number
          page?: number | null
          page_end?: number | null
          section?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "knowledge_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_documents: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          chunk_count: number
          collection: string
          created_at: string
          created_by: string
          document_type: string
          effective_from: string
          embedding_model: string | null
          error: string | null
          expires_on: string | null
          file_name: string
          id: string
          jurisdiction: string
          mime_type: string
          organization_id: string
          processing_status: string
          product: string
          rejected_at: string | null
          rejected_by: string | null
          revoked_at: string | null
          revoked_by: string | null
          series_key: string
          sha256: string | null
          storage_path: string
          submitted_at: string | null
          submitted_by: string | null
          superseded_at: string | null
          superseded_by: string | null
          title: string
          version: number
        }
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          chunk_count?: number
          collection?: string
          created_at?: string
          created_by: string
          document_type: string
          effective_from: string
          embedding_model?: string | null
          error?: string | null
          expires_on?: string | null
          file_name: string
          id?: string
          jurisdiction: string
          mime_type: string
          organization_id: string
          processing_status?: string
          product: string
          rejected_at?: string | null
          rejected_by?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          series_key: string
          sha256?: string | null
          storage_path: string
          submitted_at?: string | null
          submitted_by?: string | null
          superseded_at?: string | null
          superseded_by?: string | null
          title: string
          version: number
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          chunk_count?: number
          collection?: string
          created_at?: string
          created_by?: string
          document_type?: string
          effective_from?: string
          embedding_model?: string | null
          error?: string | null
          expires_on?: string | null
          file_name?: string
          id?: string
          jurisdiction?: string
          mime_type?: string
          organization_id?: string
          processing_status?: string
          product?: string
          rejected_at?: string | null
          rejected_by?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          series_key?: string
          sha256?: string | null
          storage_path?: string
          submitted_at?: string | null
          submitted_by?: string | null
          superseded_at?: string | null
          superseded_by?: string | null
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          amount: number | null
          bank_name: string | null
          currency: string | null
          declared_income: number | null
          duration_months: number | null
          employer_details: string | null
          employer_name: string | null
          end_date: string | null
          id: string
          investigation_id: string
          loan_reference: string | null
          product: string | null
          start_date: string | null
        }
        Insert: {
          amount?: number | null
          bank_name?: string | null
          currency?: string | null
          declared_income?: number | null
          duration_months?: number | null
          employer_details?: string | null
          employer_name?: string | null
          end_date?: string | null
          id?: string
          investigation_id: string
          loan_reference?: string | null
          product?: string | null
          start_date?: string | null
        }
        Update: {
          amount?: number | null
          bank_name?: string | null
          currency?: string | null
          declared_income?: number | null
          duration_months?: number | null
          employer_details?: string | null
          employer_name?: string | null
          end_date?: string | null
          id?: string
          investigation_id?: string
          loan_reference?: string | null
          product?: string | null
          start_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loans_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: true
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_permissions: {
        Row: {
          created_at: string
          granted_by: string
          id: string
          organization_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by: string
          id?: string
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          id?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_permissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          investigation_id: string | null
          kind: string
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          investigation_id?: string | null
          kind: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          investigation_id?: string | null
          kind?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_memberships: {
        Row: {
          id: string
          organization_id: string
          user_id: string
        }
        Insert: {
          id?: string
          organization_id: string
          user_id: string
        }
        Update: {
          id?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          kind: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          kind: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          kind?: string
          name?: string
        }
        Relationships: []
      }
      policy_retrievals: {
        Row: {
          created_at: string
          created_by: string
          embedding_model: string
          filters: Json
          id: string
          investigation_id: string
          query: string
          results: Json
          run_id: string | null
          status: string
        }
        Insert: {
          created_at?: string
          created_by: string
          embedding_model: string
          filters: Json
          id?: string
          investigation_id: string
          query: string
          results: Json
          run_id?: string | null
          status: string
        }
        Update: {
          created_at?: string
          created_by?: string
          embedding_model?: string
          filters?: Json
          id?: string
          investigation_id?: string
          query?: string
          results?: Json
          run_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "policy_retrievals_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      rule_versions: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          rule_id: string
          snapshot: Json
          version: number
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          rule_id: string
          snapshot: Json
          version: number
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          rule_id?: string
          snapshot?: Json
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "rule_versions_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "verification_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          id: string
          team_id: string
          user_id: string
        }
        Insert: {
          id?: string
          team_id: string
          user_id: string
        }
        Update: {
          id?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verification_checks: {
        Row: {
          check_key: string
          created_at: string
          evidence: Json
          expected: string | null
          explanation: string | null
          id: string
          investigation_id: string
          recommended_action: string | null
          requirement: string | null
          result: string
          run_id: string
          service: string
          severity: string
          superseded: boolean
          title: string
        }
        Insert: {
          check_key: string
          created_at?: string
          evidence?: Json
          expected?: string | null
          explanation?: string | null
          id?: string
          investigation_id: string
          recommended_action?: string | null
          requirement?: string | null
          result: string
          run_id: string
          service: string
          severity?: string
          superseded?: boolean
          title: string
        }
        Update: {
          check_key?: string
          created_at?: string
          evidence?: Json
          expected?: string | null
          explanation?: string | null
          id?: string
          investigation_id?: string
          recommended_action?: string | null
          requirement?: string | null
          result?: string
          run_id?: string
          service?: string
          severity?: string
          superseded?: boolean
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_checks_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_findings: {
        Row: {
          agent_run_id: string | null
          category: string | null
          check_id: string | null
          compliance_result: string | null
          conflicting_values: Json
          created_at: string
          description: string | null
          evidence: Json
          id: string
          investigation_id: string
          policy_citations: Json
          recommended_action: string | null
          requirement: string | null
          run_id: string | null
          severity: string
          source: string
          status: string
          superseded: boolean
          title: string
          uncertainty: string | null
        }
        Insert: {
          agent_run_id?: string | null
          category?: string | null
          check_id?: string | null
          compliance_result?: string | null
          conflicting_values?: Json
          created_at?: string
          description?: string | null
          evidence?: Json
          id?: string
          investigation_id: string
          policy_citations?: Json
          recommended_action?: string | null
          requirement?: string | null
          run_id?: string | null
          severity?: string
          source: string
          status?: string
          superseded?: boolean
          title: string
          uncertainty?: string | null
        }
        Update: {
          agent_run_id?: string | null
          category?: string | null
          check_id?: string | null
          compliance_result?: string | null
          conflicting_values?: Json
          created_at?: string
          description?: string | null
          evidence?: Json
          id?: string
          investigation_id?: string
          policy_citations?: Json
          recommended_action?: string | null
          requirement?: string | null
          run_id?: string | null
          severity?: string
          source?: string
          status?: string
          superseded?: boolean
          title?: string
          uncertainty?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "verification_findings_agent_run_id_fkey"
            columns: ["agent_run_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_findings_check_id_fkey"
            columns: ["check_id"]
            isOneToOne: false
            referencedRelation: "verification_checks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_findings_investigation_id_fkey"
            columns: ["investigation_id"]
            isOneToOne: false
            referencedRelation: "investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_rules: {
        Row: {
          active: boolean
          category: string
          comparison_method: string
          conditions: Json
          created_by: string | null
          description: string | null
          effective_from: string
          expected_behavior: string | null
          id: string
          key: string
          label: string
          organization_id: string | null
          product: string | null
          rule_type: string
          severity: string
          updated_at: string
          value: Json
          version: number
        }
        Insert: {
          active?: boolean
          category?: string
          comparison_method?: string
          conditions?: Json
          created_by?: string | null
          description?: string | null
          effective_from?: string
          expected_behavior?: string | null
          id?: string
          key: string
          label: string
          organization_id?: string | null
          product?: string | null
          rule_type?: string
          severity?: string
          updated_at?: string
          value: Json
          version?: number
        }
        Update: {
          active?: boolean
          category?: string
          comparison_method?: string
          conditions?: Json
          created_by?: string | null
          description?: string | null
          effective_from?: string
          expected_behavior?: string | null
          id?: string
          key?: string
          label?: string
          organization_id?: string | null
          product?: string | null
          rule_type?: string
          severity?: string
          updated_at?: string
          value?: Json
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "verification_rules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accessible_investigation_ids: { Args: never; Returns: string[] }
      can_read_policy_org: { Args: { _org: string }; Returns: boolean }
      can_see_medical: { Args: never; Returns: boolean }
      can_see_medical_for: {
        Args: { _investigation: string }
        Returns: boolean
      }
      claim_analysis: {
        Args: { _investigation: string; _run: string }
        Returns: undefined
      }
      colleague_user_ids: { Args: never; Returns: string[] }
      complete_document_extraction: {
        Args: {
          _actor: string
          _document: string
          _fields: Json
          _metadata: Json
          _token: string
        }
        Returns: undefined
      }
      complete_policy_ingestion: {
        Args: {
          _actor: string
          _chunks: Json
          _document: string
          _hash: string
          _model: string
        }
        Returns: undefined
      }
      find_duplicate_documents: {
        Args: { _investigation: string }
        Returns: {
          document_id: string
          file_name: string
          other_document_id: string
          other_file_name: string
          other_investigation_id: string
          other_reference: string
          sha256: string
        }[]
      }
      has_any_role: { Args: never; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_org_admin: { Args: { _org: string }; Returns: boolean }
      is_supervisor: { Args: never; Returns: boolean }
      publish_analysis: {
        Args: {
          _actor: string
          _investigation: string
          _ok: boolean
          _run: string
        }
        Returns: undefined
      }
      replace_case_document: {
        Args: { _original: string; _reason: string; _replacement: string }
        Returns: undefined
      }
      search_policy_chunks: {
        Args: {
          _as_of: string
          _collections?: string[]
          _embedding: string
          _jurisdiction: string
          _limit?: number
          _org: string
          _product: string
          _query: string
        }
        Returns: {
          chunk_id: string
          content: string
          document_id: string
          keyword_rank: number
          page: number
          score: number
          section: string
          similarity: number
          title: string
          vector_rank: number
          version: number
        }[]
      }
      user_org_ids: { Args: never; Returns: string[] }
    }
    Enums: {
      app_role:
        | "platform_admin"
        | "bank_reviewer"
        | "insurance_reviewer"
        | "supervisor"
        | "bank_admin"
        | "insurance_admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "platform_admin",
        "bank_reviewer",
        "insurance_reviewer",
        "supervisor",
        "bank_admin",
        "insurance_admin",
      ],
    },
  },
} as const
