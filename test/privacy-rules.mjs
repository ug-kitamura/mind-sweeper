// The shape rules of the privacy check: what counts as personal information or a secret in a piece of text.
// Only shapes that apply to everyone; there is no dictionary of personal words (the rules are in openspec/specs/privacy-checks).
// Used by test/check-privacy.mjs; unit tests are in test/privacy.test.ts.

/** A line that contains this marker is not reported. The exception stays visible in the diff. */
export const ALLOW_MARKER = "privacy-check: allow";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
/** Reserved for examples and tests (RFC 2606, RFC 6761). */
const EXAMPLE_DOMAIN = /(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|localhost)$/i;
/** `name@2x.png`, `tool@1.2.3.tgz` and the like are file names, not addresses. */
const FILE_ENDINGS = new Set(["png", "jpg", "jpeg", "gif", "svg", "webp", "js", "mjs", "cjs", "ts", "json", "md", "css", "html", "tgz", "zip"]);

function emailAllowed(address) {
  const at = address.lastIndexOf("@");
  const local = address.slice(0, at).toLowerCase();
  const domain = address.slice(at + 1).toLowerCase();
  if (/^no-?reply$/.test(local) || /(?:^|\.)noreply\./.test(domain)) return true;
  if (EXAMPLE_DOMAIN.test(domain)) return true;
  // What GitHub's own bots sign commits with (Dependabot's Signed-off-by line)
  if (address.toLowerCase() === "support@github.com") return true;
  return FILE_ENDINGS.has(domain.slice(domain.lastIndexOf(".") + 1));
}

const HOME_PATH = /(?:\b[A-Za-z]:[\\/]+Users[\\/]+|\/Users\/|\/home\/)([^\\/\s"'`<>()[\]{}*$%:;,|]+)/g;
/** Names that stand for "whoever you are", and the accounts of build machines. */
const PLACEHOLDER_NAMES = new Set(["user", "users", "username", "name", "yourname", "you", "me", "runner", "ubuntu", "node", "example", "public", "shared", "xxx", "...", "~"]);

const RULES = [
  {
    id: "email",
    label: "email address",
    find: (line) => [...line.matchAll(EMAIL)].map((m) => m[0]).filter((address) => !emailAllowed(address)),
  },
  {
    id: "home-path",
    label: "home folder path with a user name",
    find: (line) => [...line.matchAll(HOME_PATH)].filter((m) => !PLACEHOLDER_NAMES.has(m[1].toLowerCase())).map((m) => m[0]),
  },
  {
    id: "phone",
    label: "phone number",
    find: (line) => [
      // Japanese form: 0, then three groups of digits joined by hyphens (mobile, landline, toll-free)
      ...(line.match(/(?<![\w.-])0\d{1,4}-\d{1,4}-\d{3,4}(?![\w-])/g) ?? []),
      // International form: +, a country code, then groups of digits joined by spaces or hyphens (nine digits or more)
      ...(line.match(/(?<![\w+])\+\d{1,3}(?:[ -]\d{1,4}){2,4}(?![\w-])/g) ?? []).filter((text) => text.replace(/\D/g, "").length >= 9),
    ],
  },
  {
    id: "private-key",
    label: "private key",
    find: (line) => line.match(/-----BEGIN [A-Z ]*PRIVATE KEY-----/g) ?? [],
  },
  {
    id: "token",
    label: "GitHub or AWS token",
    find: (line) => line.match(/\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,}|(?:AKIA|ASIA)[0-9A-Z]{16})\b/g) ?? [],
  },
];

/** Shows where the match starts without repeating it (the output may land in a public log). */
function mask(text) {
  return text.slice(0, 2) + "…" + ` (${text.length} characters)`;
}

/**
 * Looks through a piece of text line by line.
 * @param {string} text
 * @returns {{ line: number, rule: string, label: string, hint: string }[]}
 */
export function findProblems(text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes(ALLOW_MARKER)) continue;
    for (const rule of RULES) {
      for (const match of rule.find(line)) problems.push({ line: i + 1, rule: rule.id, label: rule.label, hint: mask(match) });
    }
  }
  return problems;
}
