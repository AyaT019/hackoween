import {
  AuditLogEntry,
  CaseRecord,
  DocSlotKey,
  DocumentSlotData,
  NewCaseUploadPayload,
} from "@/types/onecase";

type DocSlotsRecord = Record<DocSlotKey, DocumentSlotData>;

export const DOC_SLOT_META: Record<
  DocSlotKey,
  { label: string; shortCode: string; description: string }
> = {
  id: {
    label: "National ID",
    shortCode: "id",
    description: "Identity card image",
  },
  payslip: {
    label: "Salary Slip",
    shortCode: "payslip",
    description: "Monthly payroll statement",
  },
  loan_form: {
    label: "Loan Application",
    shortCode: "loan_form",
    description: "Bank credit & income form",
  },
  health_form: {
    label: "Health Declaration",
    shortCode: "health_form",
    description: "Insurer health & job form",
  },
};

export const INITIAL_CASES: CaseRecord[] = [];

export const INITIAL_AUDIT_LOG: AuditLogEntry[] = [];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function detectDocSlotFromName(name: string): DocSlotKey | null {
  const lower = name.toLowerCase();
  if (/(^|[_\-\s/])(id|cin|identity|passport)([_\-\s.]|$)/.test(lower)) {
    return "id";
  }
  if (/(payslip|salary|fiche|paie|slip)/.test(lower)) {
    return "payslip";
  }
  if (/(loan|credit|demande|pret)/.test(lower)) {
    return "loan_form";
  }
  if (/(health|medical|sante|insurer|declaration)/.test(lower)) {
    return "health_form";
  }
  return null;
}

function extractGroupKey(file: File): {
  groupKey: string;
  labelGuess: string;
} {
  const rel = (file as File & { webkitRelativePath?: string })
    .webkitRelativePath;
  if (rel && rel.includes("/")) {
    const parts = rel.split("/").filter(Boolean);
    const folder = parts.length >= 3 ? parts[parts.length - 2] : parts[0];
    const cleaned = folder.replace(/[_-]+/g, " ").trim();
    return {
      groupKey: folder.toLowerCase(),
      labelGuess: cleaned || "Uploaded Case",
    };
  }

  const base = file.name.replace(/\.[^.]+$/, "");
  const stripped = base
    .replace(
      /[_\-\s]*(national[_\s-]*id|loan[_\s-]*form|health[_\s-]*form|payslip|salary[_\s-]*slip|loan|credit|health|medical|cin|id)[_\-\s]*/gi,
      " "
    )
    .replace(/[_-]+/g, " ")
    .trim();

  const key = stripped.toLowerCase() || base.toLowerCase();
  return {
    groupKey: key,
    labelGuess: stripped || "Uploaded Case",
  };
}

export async function parseImageFilesInParallel(
  fileList: File[],
  startingIndex: number
): Promise<NewCaseUploadPayload[]> {
  const imageFiles = fileList.filter((f) => f.type.startsWith("image/"));
  if (imageFiles.length === 0) return [];

  const entries = await Promise.all(
    imageFiles.map(async (file) => {
      const previewUrl = await readFileAsDataUrl(file);
      const { groupKey, labelGuess } = extractGroupKey(file);
      const slot = detectDocSlotFromName(file.name);
      return { file, previewUrl, groupKey, labelGuess, slot };
    })
  );

  const grouped = new Map<
    string,
    { labelGuess: string; files: NewCaseUploadPayload["files"] }
  >();

  const slotOrder: DocSlotKey[] = ["id", "payslip", "loan_form", "health_form"];

  for (const entry of entries) {
    const existing = grouped.get(entry.groupKey) ?? {
      labelGuess: entry.labelGuess,
      files: {},
    };

    const targetSlot =
      entry.slot ??
      slotOrder.find((s) => existing.files[s] === undefined) ??
      "id";

    existing.files[targetSlot] = {
      fileName: entry.file.name,
      fileSize: formatBytes(entry.file.size),
      previewUrl: entry.previewUrl,
    };
    grouped.set(entry.groupKey, existing);
  }

  const payloads: NewCaseUploadPayload[] = [];
  let offset = 0;

  for (const [, group] of grouped.entries()) {
    const num = startingIndex + offset;
    offset += 1;

    const caseIdMatch = group.labelGuess.match(/#?OC[- ]?(\d+)/i);
    const caseNumber = caseIdMatch
      ? `#OC-${caseIdMatch[1].padStart(3, "0")}`
      : `#OC-${String(num).padStart(3, "0")}`;

    const cleanLabel = group.labelGuess.replace(/#?OC[- ]?\d+/i, "").trim();

    payloads.push({
      caseNumber,
      label: cleanLabel || `Dossier ${caseNumber}`,
      files: group.files,
    });
  }

  return payloads;
}

export function buildUploadedCaseFromPayload(
  payload: NewCaseUploadPayload,
  timestampStr: string,
  uniqueSeed = 0
): CaseRecord {
  const makeSlot = (key: DocSlotKey): DocumentSlotData => {
    const file = payload.files[key];
    if (!file) {
      return {
        key,
        label: DOC_SLOT_META[key].label,
        fileName: null,
        fileSize: null,
        uploadedAt: null,
        previewUrl: null,
        status: "missing",
        extractedFields: [],
      };
    }

    return {
      key,
      label: DOC_SLOT_META[key].label,
      fileName: file.fileName,
      fileSize: file.fileSize,
      uploadedAt: timestampStr.slice(0, 16),
      previewUrl: file.previewUrl,
      status: "uploaded",
      extractedFields: [],
    };
  };

  const documents: DocSlotsRecord = {
    id: makeSlot("id"),
    payslip: makeSlot("payslip"),
    loan_form: makeSlot("loan_form"),
    health_form: makeSlot("health_form"),
  };

  return {
    id: `case-${Date.now()}-${uniqueSeed}`,
    caseNumber: payload.caseNumber,
    applicantName: payload.label || `Dossier ${payload.caseNumber}`,
    productType: "Shared Bank & Insurer",
    submittedAt: timestampStr.slice(0, 16),
    lastUpdated: timestampStr.slice(0, 16),
    status: "awaiting",
    extractionStatus: "pending",
    reviewed: false,
    flags: [],
    documents,
    matrix: [],
  };
}
