export type NavTab =
  | "dashboard"
  | "cases"
  | "documents"
  | "verification"
  | "audit";

export type InstitutionAttribution = "Bank & Insurer" | "Bank" | "Insurer";

export type SideTag = "bank" | "insurer" | "both";

export type DocSlotKey = "id" | "payslip" | "loan_form" | "health_form";

export type DocStatus = "verified" | "flagged" | "uploaded" | "missing";

export type ExtractionStatus = "pending" | "completed";

export type CaseStatus =
  | "awaiting"
  | "docs_requested"
  | "solved"
  | "rejected";

export type DecisionAction =
  | "Approved"
  | "Rejected"
  | "Requested additional documents"
  | "Batch uploaded"
  | "Case uploaded"
  | "Document updated";

export interface VerificationFlag {
  id: string;
  title: string;
  side: SideTag;
  severity: "critical" | "warning";
  conflictDetail: string;
  whyItMatters: string;
  responsibleDocs: DocSlotKey[];
}

export interface ExtractedFieldSummary {
  label: string;
  value: string;
  highlight?: "clean" | "conflict";
}

export interface DocumentSlotData {
  key: DocSlotKey;
  label: string;
  fileName: string | null;
  fileSize: string | null;
  uploadedAt: string | null;
  previewUrl: string | null;
  status: DocStatus;
  extractedFields: ExtractedFieldSummary[];
}

export interface CrossDocMatrixRow {
  field: string;
  idDoc: string;
  payslip: string;
  loanForm: string;
  healthForm: string;
  consistent: boolean;
}

export interface CaseRecord {
  id: string;
  caseNumber: string;
  applicantName: string;
  /** Filled by backend extraction — absent until extraction completes */
  nationalIdMasked?: string;
  /** Filled by backend extraction — absent until extraction completes */
  employer?: string;
  /** Filled by backend extraction — absent until extraction completes */
  loanAmountDt?: number;
  productType: string;
  submittedAt: string;
  lastUpdated: string;
  status: CaseStatus;
  extractionStatus: ExtractionStatus;
  reviewed: boolean;
  flags: VerificationFlag[];
  documents: Record<DocSlotKey, DocumentSlotData>;
  matrix: CrossDocMatrixRow[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  caseNumber: string;
  applicantName: string;
  reviewerName: string;
  role: InstitutionAttribution | "System";
  action: DecisionAction;
  comment: string;
}

export interface KpiMetrics {
  totalCases: number;
  urgentCount: number;
  awaitingCount: number;
  solved: number;
  rejected: number;
  reviewedCount: number;
  completionRate: number;
}

export interface NewCaseUploadPayload {
  caseNumber: string;
  label: string;
  files: Partial<
    Record<
      DocSlotKey,
      {
        fileName: string;
        fileSize: string;
        previewUrl: string;
      }
    >
  >;
}
