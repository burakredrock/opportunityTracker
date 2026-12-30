// Change the version when new account terms take effect. Existing accounts
// retain their original acceptance record.
export const LEGAL_VERSION = "2026-12-30-production-v1";
export const LEGAL_DATE = "30 December 2026";

// Public, owner-confirmed trading details; environment overrides allow future changes.
export const legalOperator = {
  name: "REDROCK APPS LTD",
  address: "Unit Da2 Sutherland House, 43 Sutherland Road, London, England, E17 6BU",
  companyNumber: "12246683",
  jurisdiction: "England and Wales",
  email: "support@contract-pulse.co.uk",
} as const;

export function legalIdentity(env: Record<string, string | undefined> = process.env) {
  const name = env.LEGAL_OPERATOR_NAME?.trim() ?? legalOperator.name;
  const address = env.LEGAL_OPERATOR_ADDRESS?.trim() ?? legalOperator.address;
  const companyNumber = env.LEGAL_COMPANY_NUMBER?.trim() ?? legalOperator.companyNumber;
  const jurisdiction = env.LEGAL_COMPANY_JURISDICTION?.trim() ?? legalOperator.jurisdiction;
  const email = env.LEGAL_CONTACT_EMAIL?.trim() ?? legalOperator.email;
  return {
    name, address, companyNumber, jurisdiction,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
    complete: Boolean(name && address && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && companyNumber && jurisdiction),
  };
}
