// The company code a person typed at sign-in, kept on this device so field reps type it once.
// Storage can be blocked (private mode, strict settings): then nothing is remembered.

export const COMPANY_CODE_KEY = "wk-company-code";

export function readCompanyCode() {
  try {
    return window.localStorage.getItem(COMPANY_CODE_KEY) || "";
  } catch {
    return "";
  }
}

export function rememberCompanyCode(code) {
  try {
    if (code) window.localStorage.setItem(COMPANY_CODE_KEY, code);
    else window.localStorage.removeItem(COMPANY_CODE_KEY);
  } catch {
    // Storage blocked: the code is simply typed again next time.
  }
}

export function forgetCompanyCode() {
  rememberCompanyCode("");
}
