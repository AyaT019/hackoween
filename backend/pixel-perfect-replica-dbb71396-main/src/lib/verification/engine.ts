// Deterministic verification services: bank, insurance and cross-party checks.
// Pure functions — no AI, no I/O — so they are testable and reproducible.

export type Service = "bank" | "insurance" | "cross";
export type CheckOutcome = "pass" | "fail" | "warning" | "insufficient" | "not_applicable";
export type Severity = "low" | "medium" | "high" | "critical";

export interface EvidenceRef {
  source: string; // "declared" or document file name
  document_id?: string;
  field: string;
  value: string | null;
  page?: number | null;
}

export interface CheckResult {
  service: Service;
  check_key: string;
  title: string;
  result: CheckOutcome;
  severity: Severity;
  explanation: string;
  expected: string;
  evidence: EvidenceRef[];
  requirement: string;
  recommended_action: string;
}

export interface CaseInput {
  borrower: {
    full_name: string | null;
    id_number: string | null;
    date_of_birth: string | null;
  } | null;
  loan: {
    loan_reference: string | null;
    amount: number | null;
    duration_months: number | null;
    start_date: string | null;
    end_date: string | null;
    declared_income: number | null;
    employer_name: string | null;
  } | null;
  insurance: {
    policy_number: string | null;
    insured_amount: number | null;
    coverage_start: string | null;
    coverage_end: string | null;
    premium_amount: number | null;
    occupation: string | null;
  } | null;
  documents: { id: string; file_name: string; classified_type: string | null; status: string }[];
  fields: {
    document_id: string | null;
    field_key: string;
    value: string | null;
    page: number | null;
  }[];
  rules: Record<string, Record<string, unknown>>;
  healthDeclarationPresent: boolean;
}

export const normalizeText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const normalizeId = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const toNumber = (s: string | number | null | undefined): number | null => {
  if (s === null || s === undefined || s === "") return null;
  if (typeof s === "number") return Number.isFinite(s) ? s : null;
  if (!/\d/.test(s)) return null;
  const n = Number(
    s
      .replace(/\s/g, "")
      .replace(/,(\d{1,2})$/, ".$1")
      .replace(/[^0-9.-]/g, ""),
  );
  return Number.isFinite(n) ? n : null;
};
export const toDate = (s: string | null | undefined): Date | null => {
  if (!s) return null;
  const d = new Date(s.length === 10 ? `${s}T00:00:00Z` : s);
  if (Number.isNaN(d.getTime())) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s) && d.toISOString().slice(0, 10) !== s) return null;
  return d;
};
export function ageAt(dob: string, at: string): number | null {
  const b = toDate(dob),
    a = toDate(at);
  if (!b || !a) return null;
  let age = a.getUTCFullYear() - b.getUTCFullYear();
  const m = a.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && a.getUTCDate() < b.getUTCDate())) age--;
  return age;
}
export function monthsBetween(start: string, end: string): number | null {
  const s = toDate(start),
    e = toDate(end);
  if (!s || !e) return null;
  let m = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth());
  if (e.getUTCDate() >= s.getUTCDate() - 1) m += 1; // inclusive end date (e.g. 03-01 → 02-28 = 12m)
  return m;
}
export const withinPct = (a: number, b: number, pct: number) =>
  Math.abs(a - b) <= (Math.max(Math.abs(a), Math.abs(b)) * pct) / 100 + 1e-9;

type Kind = "text" | "id" | "date" | "number";
const same = (kind: Kind, a: string, b: string, pct: number) => {
  if (kind === "text") return normalizeText(a) === normalizeText(b);
  if (kind === "id") return normalizeId(a) === normalizeId(b);
  if (kind === "date") { const left = toDate(a), right = toDate(b); return !!left && !!right && left.getTime() === right.getTime(); }
  const x = toNumber(a),
    y = toNumber(b);
  return x !== null && y !== null && withinPct(x, y, pct);
};

export const ruleNum = (
  rules: CaseInput["rules"],
  key: string,
  fallback: number,
  prop = "value",
) => {
  const v = rules[key]?.[prop];
  return typeof v === "number" ? v : fallback;
};
export const ruleList = (rules: CaseInput["rules"], key: string): string[] => {
  const v = rules[key]?.["value"];
  return Array.isArray(v) ? v.map(String) : [];
};

export function runVerification(input: CaseInput): CheckResult[] {
  const out: CheckResult[] = [];
  const docById = new Map(input.documents.map((d) => [d.id, d]));
  const amountTol = ruleNum(input.rules, "amount_tolerance_pct", 1);
  const incomeTol = ruleNum(input.rules, "income_tolerance_pct", 5);

  const values = (key: string, types?: string[]): EvidenceRef[] =>
    input.fields
      .filter((f) => f.field_key === key && f.value !== null && f.value !== "")
      .filter((f) => {
        if (!types) return true;
        const d = f.document_id ? docById.get(f.document_id) : undefined;
        return !!d && types.includes(d.classified_type ?? "");
      })
      .map((f) => {
        const d = f.document_id ? docById.get(f.document_id) : undefined;
        return {
          source: d?.file_name ?? "manual entry",
          ...(f.document_id ? { document_id: f.document_id } : {}),
          field: key,
          value: f.value,
          page: f.page,
        };
      });
  const declared = (field: string, v: string | number | null | undefined): EvidenceRef[] =>
    v === null || v === undefined || v === ""
      ? []
      : [{ source: "declared", field, value: String(v) }];
  const hasDoc = (t: string) =>
    input.documents.some((d) => d.classified_type === t && d.status !== "failed");

  const push = (
    c: Omit<CheckResult, "requirement" | "recommended_action"> & Partial<CheckResult>,
  ) => out.push({ requirement: "Data consistency", recommended_action: "", ...c } as CheckResult);

  // Generic consistency check across declared value and document values.
  const consistency = (o: {
    service: Service;
    key: string;
    title: string;
    kind: Kind;
    field: string;
    declared: string | number | null | undefined;
    types: string[];
    pct?: number;
    severity: Severity;
    requirement?: string;
    action: string;
  }) => {
    const ev = [...declared(o.field, o.declared), ...values(o.field, o.types)];
    if (ev.length < 2) {
      push({
        service: o.service,
        check_key: o.key,
        title: o.title,
        result: "insufficient",
        severity: "low",
        explanation: `Not enough sources to compare ${o.field.replace(/_/g, " ")} (found ${ev.length}).`,
        expected: "At least two sources (declaration and a supporting document)",
        evidence: ev,
        recommended_action: "Upload or extract the supporting document.",
        ...(o.requirement ? { requirement: o.requirement } : {}),
      });
      return;
    }
    const base = ev[0]!;
    const conflicts = ev.filter((e) => !same(o.kind, base.value ?? "", e.value ?? "", o.pct ?? 0));
    const pass = conflicts.length === 0;
    push({
      service: o.service,
      check_key: o.key,
      title: o.title,
      result: pass ? "pass" : "fail",
      severity: pass ? "low" : o.severity,
      explanation: pass
        ? `All ${ev.length} sources agree on ${o.field.replace(/_/g, " ")}.`
        : `${conflicts.length} source(s) differ from ${base.source}: ${conflicts.map((c) => `${c.source} = "${c.value}"`).join("; ")} vs "${base.value}".`,
      expected:
        o.kind === "number" && o.pct
          ? `Values agree within ${o.pct}%`
          : o.kind === "text"
            ? "Same value after normalizing case, accents and spacing"
            : "Identical value",
      evidence: ev,
      recommended_action: pass ? "" : o.action,
      ...(o.requirement ? { requirement: o.requirement } : {}),
    });
  };

  const b = input.borrower,
    l = input.loan,
    ins = input.insurance;
  const bankDocs = ["identity", "income", "employment", "loan_agreement"];
  const insDocs = ["insurance_application", "insurance_policy"];

  // ---------- Bank verification ----------
  consistency({
    service: "bank",
    key: "bank.identity_name",
    title: "Borrower name consistency",
    kind: "text",
    field: "full_name",
    declared: b?.full_name,
    types: bankDocs,
    severity: "high",
    action:
      "Compare the identity document with other bank documents and confirm the borrower's legal name.",
  });
  consistency({
    service: "bank",
    key: "bank.identity_id",
    title: "Identification number",
    kind: "id",
    field: "id_number",
    declared: b?.id_number,
    types: ["identity"],
    severity: "high",
    action: "Verify the identification number against the original identity document.",
  });
  consistency({
    service: "bank",
    key: "bank.identity_dob",
    title: "Date of birth",
    kind: "date",
    field: "date_of_birth",
    declared: b?.date_of_birth,
    types: ["identity"],
    severity: "high",
    action: "Confirm the date of birth on the original identity document.",
  });
  consistency({
    service: "bank",
    key: "bank.income",
    title: "Declared income vs proof of income",
    kind: "number",
    field: "monthly_income",
    declared: l?.declared_income,
    types: ["income"],
    pct: incomeTol,
    severity: "high",
    action: "Request recent payslips or bank statements to confirm income.",
  });
  {
    const annual = values("annual_salary", ["employment"]);
    const payslip = values("monthly_income", ["income"]);
    const monthlyRefs = [...declared("monthly_income", l?.declared_income), ...payslip];
    if (annual.length && monthlyRefs.length) {
      const a = toNumber(annual[0]!.value)! / 12;
      const conflicts = monthlyRefs.filter((m) => {
        const v = toNumber(m.value);
        return v === null || !withinPct(v, a, incomeTol);
      });
      push({
        service: "bank",
        check_key: "bank.income_employment",
        title: "Income vs employment certificate",
        result: conflicts.length ? "fail" : "pass",
        severity: conflicts.length ? "high" : "low",
        explanation: conflicts.length
          ? `Employment certificate implies ${a.toFixed(0)}/month, but ${conflicts.map((c) => `${c.source} states ${c.value}`).join("; ")}.`
          : "Monthly income is consistent with the annual salary on the employment certificate.",
        expected: `Monthly income ≈ annual salary / 12 (±${incomeTol}%)`,
        evidence: [...monthlyRefs, ...annual],
        requirement: "Data consistency",
        recommended_action: conflicts.length
          ? "Contact the employer or request tax documents to confirm the actual salary."
          : "",
      });
    }
  }
  consistency({
    service: "bank",
    key: "bank.employer",
    title: "Employer information",
    kind: "text",
    field: "employer_name",
    declared: l?.employer_name,
    types: ["income", "employment"],
    severity: "medium",
    action: "Confirm the employer with the employment certificate.",
  });
  consistency({
    service: "bank",
    key: "bank.loan_reference",
    title: "Loan reference",
    kind: "id",
    field: "loan_reference",
    declared: l?.loan_reference,
    types: ["loan_agreement", "repayment_schedule"],
    severity: "high",
    action: "Check the loan reference on the signed agreement.",
  });
  consistency({
    service: "bank",
    key: "bank.loan_amount",
    title: "Loan amount",
    kind: "number",
    field: "loan_amount",
    declared: l?.amount,
    types: ["loan_agreement", "repayment_schedule"],
    pct: amountTol,
    severity: "high",
    action: "Reconcile the loan amount with the signed agreement.",
  });
  consistency({
    service: "bank",
    key: "bank.loan_duration",
    title: "Loan duration",
    kind: "number",
    field: "loan_duration_months",
    declared: l?.duration_months,
    types: ["loan_agreement"],
    severity: "medium",
    action: "Confirm the loan duration on the agreement.",
  });
  {
    const count = values("installment_count", ["repayment_schedule"]);
    if (count.length && l?.duration_months) {
      const ok = toNumber(count[0]!.value) === l.duration_months;
      push({
        service: "bank",
        check_key: "bank.schedule",
        title: "Repayment schedule consistency",
        result: ok ? "pass" : "fail",
        severity: ok ? "low" : "medium",
        explanation: ok
          ? "Number of installments matches the loan duration."
          : `Schedule lists ${count[0]!.value} installments but the loan runs ${l.duration_months} months.`,
        expected: "Installment count = loan duration in months",
        evidence: [...declared("loan_duration_months", l.duration_months), ...count],
        recommended_action: ok ? "" : "Request a corrected repayment schedule.",
      });
    }
  }
  {
    const inst = values("monthly_installment", ["loan_agreement", "repayment_schedule"]);
    const max = ruleNum(input.rules, "max_debt_ratio", 0.35);
    const incomes = [
      ...declared("monthly_income", l?.declared_income),
      ...values("monthly_income", ["income"]),
    ];
    const annual = values("annual_salary", ["employment"]).map((a) => ({
      ...a,
      value: String((toNumber(a.value) ?? 0) / 12),
      field: "annual_salary / 12",
    }));
    const all = [...incomes, ...annual].filter((x) => toNumber(x.value));
    if (inst.length && all.length) {
      const installment = toNumber(inst[0]!.value)!;
      const lowest = all.reduce((m, x) => (toNumber(x.value)! < toNumber(m.value)! ? x : m));
      const ratio = installment / toNumber(lowest.value)!;
      const ok = ratio <= max;
      push({
        service: "bank",
        check_key: "bank.debt_ratio",
        title: "Debt-to-income ratio",
        result: ok ? "pass" : "warning",
        severity: ok ? "low" : "medium",
        explanation: `Installment ${installment} / lowest documented monthly income ${Number(lowest.value).toFixed(0)} (${lowest.source}) = ${(ratio * 100).toFixed(1)}%.`,
        expected: `≤ ${(max * 100).toFixed(0)}%`,
        evidence: [...inst.slice(0, 1), lowest],
        requirement: "Business rule: max_debt_ratio (fictional, configurable)",
        recommended_action: ok ? "" : "Review affordability with the confirmed income.",
      });
    }
  }
  {
    const req = ruleList(input.rules, "required_bank_documents");
    const missing = req.filter((t) => !hasDoc(t));
    push({
      service: "bank",
      check_key: "bank.required_docs",
      title: "Required bank documents",
      result: missing.length ? "fail" : "pass",
      severity: missing.length ? "medium" : "low",
      explanation: missing.length
        ? `Missing: ${missing.join(", ").replace(/_/g, " ")}.`
        : "All required bank documents are present.",
      expected: req.join(", ").replace(/_/g, " "),
      evidence: [],
      requirement: "Business rule: required_bank_documents (fictional, configurable)",
      recommended_action: missing.length ? "Request the missing documents from the borrower." : "",
    });
  }

  // ---------- Insurance verification ----------
  consistency({
    service: "insurance",
    key: "ins.identity_name",
    title: "Insured person's name",
    kind: "text",
    field: "full_name",
    declared: b?.full_name,
    types: insDocs,
    severity: "high",
    action: "Confirm the insured person's identity on the application.",
  });
  consistency({
    service: "insurance",
    key: "ins.identity_id",
    title: "Insured person's identification number",
    kind: "id",
    field: "id_number",
    declared: b?.id_number,
    types: ["insurance_application"],
    severity: "high",
    action: "Compare the identification number on the application with the identity document.",
  });
  consistency({
    service: "insurance",
    key: "ins.identity_dob",
    title: "Insured person's date of birth",
    kind: "date",
    field: "date_of_birth",
    declared: b?.date_of_birth,
    types: ["insurance_application"],
    severity: "high",
    action: "Confirm the date of birth on the application.",
  });
  {
    const minA = ruleNum(input.rules, "min_entry_age", 18),
      maxA = ruleNum(input.rules, "max_entry_age", 65),
      maxEnd = ruleNum(input.rules, "max_age_at_coverage_end", 75);
    if (b?.date_of_birth && ins?.coverage_start) {
      const age = ageAt(b.date_of_birth, ins.coverage_start)!;
      const ok = age >= minA && age <= maxA;
      push({
        service: "insurance",
        check_key: "ins.entry_age",
        title: "Age at coverage start",
        result: ok ? "pass" : "fail",
        severity: ok ? "low" : "high",
        explanation: `Insured person is ${age} at coverage start (${ins.coverage_start}).`,
        expected: `${minA}–${maxA} years`,
        evidence: [
          ...declared("date_of_birth", b.date_of_birth),
          ...declared("coverage_start", ins.coverage_start),
        ],
        requirement: "Business rule: min_entry_age / max_entry_age (fictional, configurable)",
        recommended_action: ok ? "" : "Refer to the insurer's underwriting team.",
      });
    } else
      push({
        service: "insurance",
        check_key: "ins.entry_age",
        title: "Age at coverage start",
        result: "insufficient",
        severity: "medium",
        explanation: "Date of birth or coverage start is missing.",
        expected: `${minA}–${maxA} years`,
        evidence: [],
        requirement: "Business rule: min_entry_age / max_entry_age (fictional, configurable)",
        recommended_action: "Provide date of birth and coverage start.",
      });
    if (b?.date_of_birth && ins?.coverage_end) {
      const age = ageAt(b.date_of_birth, ins.coverage_end)!;
      const ok = age <= maxEnd;
      push({
        service: "insurance",
        check_key: "ins.end_age",
        title: "Age at coverage end",
        result: ok ? "pass" : "fail",
        severity: ok ? "low" : "high",
        explanation: `Insured person would be ${age} at coverage end (${ins.coverage_end}).`,
        expected: `≤ ${maxEnd} years`,
        evidence: [
          ...declared("date_of_birth", b.date_of_birth),
          ...declared("coverage_end", ins.coverage_end),
        ],
        requirement: "Business rule: max_age_at_coverage_end (fictional, configurable)",
        recommended_action: ok ? "" : "Discuss a shorter coverage term or an alternative product.",
      });
    }
  }
  consistency({
    service: "insurance",
    key: "ins.policy_number",
    title: "Policy number",
    kind: "id",
    field: "policy_number",
    declared: ins?.policy_number,
    types: ["insurance_policy", "premium_schedule"],
    severity: "medium",
    action: "Confirm the policy number with the insurer.",
  });
  consistency({
    service: "insurance",
    key: "ins.insured_amount",
    title: "Insured amount",
    kind: "number",
    field: "insured_amount",
    declared: ins?.insured_amount,
    types: ["insurance_application", "insurance_policy", "premium_schedule"],
    pct: amountTol,
    severity: "high",
    action:
      "Reconcile the insured amount across the application, certificate and premium schedule.",
  });
  consistency({
    service: "insurance",
    key: "ins.coverage_start",
    title: "Coverage start date",
    kind: "date",
    field: "coverage_start",
    declared: ins?.coverage_start,
    types: insDocs,
    severity: "medium",
    action: "Confirm the coverage start date on the certificate.",
  });
  consistency({
    service: "insurance",
    key: "ins.coverage_end",
    title: "Coverage end date",
    kind: "date",
    field: "coverage_end",
    declared: ins?.coverage_end,
    types: insDocs,
    severity: "medium",
    action: "Confirm the coverage end date on the certificate.",
  });
  consistency({
    service: "insurance",
    key: "ins.premium",
    title: "Premium amount",
    kind: "number",
    field: "premium_amount",
    declared: ins?.premium_amount,
    types: ["insurance_policy", "premium_schedule"],
    pct: amountTol,
    severity: "medium",
    action: "Reconcile the premium with the premium schedule.",
  });
  if (ins?.premium_amount && ins.insured_amount) {
    const pct = (ins.premium_amount / ins.insured_amount) * 100;
    const min = ruleNum(input.rules, "premium_rate_range", 0.005, "min_pct"),
      max = ruleNum(input.rules, "premium_rate_range", 0.05, "max_pct");
    const ok = pct >= min && pct <= max;
    push({
      service: "insurance",
      check_key: "ins.premium_rate",
      title: "Premium plausibility",
      result: ok ? "pass" : "warning",
      severity: ok ? "low" : "medium",
      explanation: `Monthly premium is ${pct.toFixed(4)}% of the insured amount.`,
      expected: `${min}%–${max}%`,
      evidence: [
        ...declared("premium_amount", ins.premium_amount),
        ...declared("insured_amount", ins.insured_amount),
      ],
      requirement: "Business rule: premium_rate_range (fictional, configurable)",
      recommended_action: ok ? "" : "Ask the insurer to confirm the premium calculation.",
    });
  }
  {
    const excluded = ruleList(input.rules, "excluded_occupations").map(normalizeText);
    const occ = [
      ...declared("occupation", ins?.occupation),
      ...values("occupation", ["insurance_application", "employment"]),
    ];
    if (occ.length) {
      const hits = occ.filter((o) => excluded.includes(normalizeText(o.value ?? "")));
      push({
        service: "insurance",
        check_key: "ins.occupation",
        title: "Occupation conditions",
        result: hits.length ? "fail" : "pass",
        severity: hits.length ? "high" : "low",
        explanation: hits.length
          ? `Occupation "${hits[0]!.value}" is on the excluded occupations list.`
          : "Occupation is not excluded by product conditions.",
        expected: "Occupation not in excluded list",
        evidence: occ,
        requirement: "Business rule: excluded_occupations (fictional, configurable)",
        recommended_action: hits.length
          ? "Refer to underwriting; the product condition excludes this occupation."
          : "",
      });
    }
  }
  {
    const req = ruleList(input.rules, "required_insurance_documents");
    const missing = req.filter((t) => !hasDoc(t));
    push({
      service: "insurance",
      check_key: "ins.required_docs",
      title: "Required insurance documents",
      result: missing.length ? "fail" : "pass",
      severity: missing.length ? "high" : "low",
      explanation: missing.length
        ? `Missing: ${missing.join(", ").replace(/_/g, " ")}.`
        : "All required insurance documents are present.",
      expected: req.join(", ").replace(/_/g, " "),
      evidence: [],
      requirement: "Business rule: required_insurance_documents (fictional, configurable)",
      recommended_action: missing.length
        ? "Request the missing documents from the insurer or applicant."
        : "",
    });
  }
  push({
    service: "insurance",
    check_key: "ins.health_declaration",
    title: "Health declaration on file",
    result: input.healthDeclarationPresent ? "pass" : "fail",
    severity: input.healthDeclarationPresent ? "low" : "medium",
    explanation: input.healthDeclarationPresent
      ? "A health declaration is recorded (content restricted to insurance reviewers)."
      : "No health declaration is recorded for this application.",
    expected: "Health declaration present",
    evidence: [],
    requirement: "Fictional MVP requirement",
    recommended_action: input.healthDeclarationPresent
      ? ""
      : "Ask the applicant to complete the health questionnaire.",
  });

  // ---------- Cross-party reconciliation ----------
  const crossCompare = (
    key: string,
    title: string,
    field: string,
    kind: Kind,
    bankTypes: string[],
    insTypes: string[],
    severity: Severity,
  ) => {
    const bv = values(field, bankTypes),
      iv = values(field, insTypes);
    if (!bv.length || !iv.length) {
      push({
        service: "cross",
        check_key: key,
        title,
        result: "insufficient",
        severity: "low",
        explanation: `${field.replace(/_/g, " ")} is missing on the ${!bv.length ? "bank" : "insurance"} side.`,
        expected: "Present on both sides",
        evidence: [...bv, ...iv],
        recommended_action: "Extract or provide the missing value.",
      });
      return;
    }
    const conflicts = iv.filter((i) =>
      bv.some((x) => !same(kind, x.value ?? "", i.value ?? "", 0)),
    );
    push({
      service: "cross",
      check_key: key,
      title,
      result: conflicts.length ? "fail" : "pass",
      severity: conflicts.length ? severity : "low",
      explanation: conflicts.length
        ? `Bank records (${bv.map((x) => `${x.source}: "${x.value}"`).join("; ")}) differ from insurance records (${iv.map((x) => `${x.source}: "${x.value}"`).join("; ")}).`
        : "Bank and insurance records agree.",
      expected: "Same value in bank and insurance records",
      evidence: [...bv, ...iv],
      recommended_action: conflicts.length
        ? "Determine which institution holds the correct value and request correction."
        : "",
    });
  };
  crossCompare(
    "cross.name",
    "Borrower name: bank vs insurance",
    "full_name",
    "text",
    bankDocs,
    insDocs,
    "high",
  );
  crossCompare(
    "cross.id_number",
    "Identification number: bank vs insurance",
    "id_number",
    "id",
    ["identity"],
    ["insurance_application"],
    "high",
  );
  crossCompare(
    "cross.dob",
    "Date of birth: bank vs insurance",
    "date_of_birth",
    "date",
    ["identity"],
    ["insurance_application"],
    "high",
  );
  crossCompare(
    "cross.loan_reference",
    "Loan reference on insurance application",
    "loan_reference",
    "id",
    ["loan_agreement"],
    ["insurance_application"],
    "medium",
  );
  {
    const ratio = ruleNum(input.rules, "min_insured_to_loan_ratio", 1);
    const insured =
      values("insured_amount", ["insurance_policy"])[0] ??
      declared("insured_amount", ins?.insured_amount)[0];
    const loanAmt =
      values("loan_amount", ["loan_agreement"])[0] ?? declared("loan_amount", l?.amount)[0];
    if (insured && loanAmt) {
      const r = toNumber(insured.value)! / toNumber(loanAmt.value)!;
      const ok = r + 1e-9 >= ratio * (1 - amountTol / 100);
      push({
        service: "cross",
        check_key: "cross.insured_vs_loan",
        title: "Insured amount vs loan amount",
        result: ok ? "pass" : "fail",
        severity: ok ? "low" : "high",
        explanation: `Insured ${insured.value} (${insured.source}) / loan ${loanAmt.value} (${loanAmt.source}) = ${(r * 100).toFixed(1)}%.`,
        expected: `≥ ${(ratio * 100).toFixed(0)}% of the loan amount (tolerance ${amountTol}%)`,
        evidence: [loanAmt, insured],
        requirement:
          "Contractual relationship: min_insured_to_loan_ratio (fictional, configurable)",
        recommended_action: ok ? "" : "Ask the insurer to explain or correct the insured amount.",
      });
    }
  }
  if (l?.duration_months && ins?.coverage_start && ins.coverage_end) {
    const tol = ruleNum(input.rules, "coverage_duration_tolerance_months", 1);
    const cov = monthsBetween(ins.coverage_start, ins.coverage_end)!;
    const ok = Math.abs(cov - l.duration_months) <= tol;
    push({
      service: "cross",
      check_key: "cross.duration",
      title: "Loan duration vs coverage duration",
      result: ok ? "pass" : "fail",
      severity: ok ? "low" : "medium",
      explanation: `Loan runs ${l.duration_months} months; coverage runs ${cov} months.`,
      expected: `Difference ≤ ${tol} month(s)`,
      evidence: [
        ...declared("loan_duration_months", l.duration_months),
        ...declared("coverage_start", ins.coverage_start),
        ...declared("coverage_end", ins.coverage_end),
      ],
      requirement: "Business rule: coverage_duration_tolerance_months (fictional, configurable)",
      recommended_action: ok ? "" : "Align coverage dates with the loan term.",
    });
  }
  if (l?.start_date && ins?.coverage_start) {
    const days = Math.abs(
      (toDate(ins.coverage_start)!.getTime() - toDate(l.start_date)!.getTime()) / 86400000,
    );
    const ok = days <= 31;
    push({
      service: "cross",
      check_key: "cross.start_dates",
      title: "Loan start vs coverage start",
      result: ok ? "pass" : "warning",
      severity: ok ? "low" : "medium",
      explanation: `Coverage starts ${days.toFixed(0)} day(s) from the loan start.`,
      expected: "Within 31 days",
      evidence: [
        ...declared("loan_start_date", l.start_date),
        ...declared("coverage_start", ins.coverage_start),
      ],
      recommended_action: ok ? "" : "Confirm there is no uncovered period.",
    });
  }
  return out;
}
