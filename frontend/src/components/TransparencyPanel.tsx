"use client";

import React from "react";
import { CheckCircle2, Info, ShieldOff } from "lucide-react";

const CHECKED_ITEMS = [
  "ID number format",
  "Document expiration date",
  "Name consistency",
  "Salary calculations",
];

const NOT_CHECKED_ITEMS = [
  "Authenticity of the national ID",
  "Actual employer confirmation",
  "Real salary verification",
];

export function TransparencyPanel() {
  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <h3 className="text-base font-semibold text-slate-900">
        Verification Scope
      </h3>
      <p className="mt-0.5 text-xs text-slate-500">
        What OneCase checks automatically vs. what requires human judgment.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Checked */}
        <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/30 p-4">
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-emerald-800">
            Checked
          </h4>
          <ul className="space-y-2">
            {CHECKED_ITEMS.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 text-xs font-medium text-slate-700"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* NOT Checked */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-600">
            NOT Checked
          </h4>
          <ul className="space-y-2">
            {NOT_CHECKED_ITEMS.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 text-xs font-medium text-slate-600"
              >
                <ShieldOff className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
        <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        OneCase flags inconsistencies for human review and never auto-approves
        or claims fraud detection.
      </p>
    </section>
  );
}
