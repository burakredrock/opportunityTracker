// Change the version when new account terms take effect. Existing accounts
// retain their original acceptance record.
export const LEGAL_VERSION = "2026-12-18-billing-v1";
export const LEGAL_DATE = "18 December 2026";

export function legalIdentity(env: Record<string, string | undefined> = process.env) {
  const name = env.LEGAL_OPERATOR_NAME?.trim() || "";
  const address = env.LEGAL_OPERATOR_ADDRESS?.trim() || "";
  const companyNumber = env.LEGAL_COMPANY_NUMBER?.trim() || "";
  const jurisdiction = env.LEGAL_COMPANY_JURISDICTION?.trim() || "";
  const email = env.LEGAL_CONTACT_EMAIL?.trim() || "";
  return {
    name, address, companyNumber, jurisdiction,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
    complete: Boolean(name && address && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && (!companyNumber || jurisdiction)),
  };
}
