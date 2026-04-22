import { useCallback, useState } from "react";
import { supabase } from "../supabaseClient";
import { checkTenderEligibility, type EligibilityResult, type SummarySection } from "../lib/groqSummarize";
import { logActivity } from "../lib/activityLog";
import { verdictFromChecks } from "./tenderDetailsHelpers";
import { fetchTenderBundle, type CompanyDocSummaryRow } from "./tenderDetailsFetch";
import type { CompanyProfile, SummaryState, Tender, TenderDetailsEligibilityState } from "./tenderDetailsTypes";

type LoadedBundle = NonNullable<Awaited<ReturnType<typeof fetchTenderBundle>>>;

export function useTenderEligibility(
  summaries: Record<string, SummaryState>,
  companyDocs: CompanyDocSummaryRow[],
) {
  const [eligibility, setEligibility] = useState<TenderDetailsEligibilityState>({ status: "idle" });

  const hydrateFromServerBundle = useCallback((bundle: LoadedBundle) => {
    if (bundle.eligibility) setEligibility(bundle.eligibility);
    else setEligibility({ status: "idle" });
  }, []);

  const hideEligibilityPanel = useCallback(() => {
    setEligibility({ status: "idle" });
  }, []);

  const handleCheckEligibility = useCallback(
    async (force: boolean, tenderId: string | undefined, tender: Tender | null, company: CompanyProfile | null) => {
      if (!company?.company_name || !tenderId) return;
      if (!force && eligibility.status === "done") {
        setEligibility({ status: "idle" });
        return;
      }
      if (eligibility.status === "loading") return;

      const summarized = Object.entries(summaries)
        .filter(([, v]) => v.status === "done")
        .map(([docId, v]) => {
          const doc = tender?.tender_documents?.find((d) => d.id === docId);
          return {
            fileName: doc?.file_name ?? "Document",
            sections: (v as { status: "done"; sections: SummarySection[] }).sections,
          };
        });

      const explicitCriteriaLines: string[] = [];
      if (tender?.eligibility_criteria?.trim()) {
        explicitCriteriaLines.push(`Eligibility Text: ${tender.eligibility_criteria.trim()}`);
      }
      if (tender?.required_turnover) {
        explicitCriteriaLines.push(`Required Turnover (INR): ${tender.required_turnover}`);
      }
      if (tender?.required_experience_years) {
        explicitCriteriaLines.push(`Required Experience (years): ${tender.required_experience_years}`);
      }
      if (explicitCriteriaLines.length) {
        summarized.push({
          fileName: "Tender Master Record",
          sections: [
            {
              title: "Eligibility & Requirements",
              content: explicitCriteriaLines.join("\n"),
            },
          ],
        });
      }

      if (!summarized.length) {
        setEligibility({
          status: "error",
          message: "Please summarize at least one tender document first, then check eligibility.",
        });
        return;
      }

      setEligibility({ status: "loading" });
      try {
        const companyDocSummaries = companyDocs.map((d) => ({
          fileName: `${d.docType}: ${d.fileName}`,
          sections: d.sections,
        }));

        const combinedText = summarized.map((s) => s.sections.map((sec) => sec.content).join("\n\n")).join("\n\n---\n\n");

        const result = await checkTenderEligibility(
          combinedText,
          summarized,
          company as Record<string, unknown>,
          tender?.title,
          companyDocSummaries,
        );

        let finalResult = result;
        if (result.checks.length === 0 && explicitCriteriaLines.length) {
          const checks: EligibilityResult["checks"] = [];
          if (tender?.required_turnover) {
            const yours = Number(company?.avg_annual_turnover ?? 0);
            const required = Number(tender.required_turnover);
            checks.push({
              criterion: "Annual Turnover",
              required: `>= ₹${required.toLocaleString("en-IN")}`,
              yours: yours ? `₹${yours.toLocaleString("en-IN")}` : "Not provided",
              pass: !!yours && yours >= required,
              note: "Deterministic fallback check from tender master fields.",
            });
          }
          if (tender?.required_experience_years) {
            const yours = Number(company?.experience_years ?? 0);
            const required = Number(tender.required_experience_years);
            checks.push({
              criterion: "Experience",
              required: `>= ${required} years`,
              yours: yours ? `${yours} years` : "Not provided",
              pass: !!yours && yours >= required,
              note: "Deterministic fallback check from tender master fields.",
            });
          }
          if (checks.length) {
            finalResult = {
              verdict: verdictFromChecks(checks),
              summary: "Eligibility derived from tender master criteria and company profile fields.",
              checks,
            };
          }
        }

        await supabase.from("tenders").update({ ai_eligibility: finalResult }).eq("id", tenderId);

        await logActivity("eligibility_checked", "tender", tenderId, {
          title: tender?.title,
          verdict: finalResult.verdict,
        });

        setEligibility({ status: "done", result: finalResult });
      } catch (err: unknown) {
        let msg = "Eligibility check failed.";
        if (err instanceof Error) {
          if (err.message === "GROQ_KEY_MISSING") {
            msg = "LLM not configured. Set VITE_GROQ_API_KEY for Groq or VITE_USE_OLLAMA=true for local Ollama in .env.";
          } else {
            msg = err.message;
          }
        }
        setEligibility({ status: "error", message: msg });
      }
    },
    [summaries, companyDocs, eligibility.status],
  );

  return {
    eligibility,
    hydrateFromServerBundle,
    hideEligibilityPanel,
    handleCheckEligibility,
  };
}
