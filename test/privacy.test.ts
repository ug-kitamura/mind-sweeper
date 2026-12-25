// Unit tests for the shape rules of the privacy check (test/privacy-rules.mjs).
// The samples are put together from pieces so that this file itself passes the check.
import { strict as assert } from "node:assert";
import { ALLOW_MARKER, findProblems } from "./privacy-rules.mjs";

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error("FAIL: " + name);
    throw e;
  }
}

const rules = (text: string) => findProblems(text).map((p) => p.rule);
const AT = "@";
const person = "taro.yamada" + AT + "mail.co.jp";

test("An email address is reported with its line and rule, without the address itself", () => {
  const found = findProblems("first line\ncontact: " + person);
  assert.equal(found.length, 1);
  assert.equal(found[0].line, 2);
  assert.equal(found[0].rule, "email");
  assert.ok(!found[0].hint.includes("yamada"));
});

test("No-reply addresses, example domains and GitHub's bot address are not reported", () => {
  assert.deepEqual(rules("Co-Authored-By: Claude <noreply" + AT + "anthropic.com>"), []);
  assert.deepEqual(rules("12345+someone" + AT + "users.noreply.github.com"), []);
  assert.deepEqual(rules("no-reply" + AT + "service.io"), []);
  assert.deepEqual(rules("jane" + AT + "example.com and bob" + AT + "sub.example.org"), []);
  assert.deepEqual(rules("Signed-off-by: dependabot[bot] <support" + AT + "github.com>"), []);
});

test("Package versions, scopes, actions and file names are not email addresses", () => {
  assert.deepEqual(rules("eslint@9.39.5 html-to-image@2.3.3 @types/node actions/checkout@v7 npx -y @fission-ai/openspec@latest"), []);
  assert.deepEqual(rules("icon" + AT + "2x.png"), []);
});

test("A home folder path with a user name is reported, in the Windows, macOS and Linux forms", () => {
  assert.deepEqual(rules("C:\\Users\\" + "tyamada\\Documents"), ["home-path"]);
  assert.deepEqual(rules("C:\\\\Users\\\\" + "tyamada\\\\vault"), ["home-path"]);
  assert.deepEqual(rules("/Users/" + "tyamada/vault/note.md"), ["home-path"]);
  assert.deepEqual(rules("cd /home/" + "tyamada/work"), ["home-path"]);
});

test("Placeholder names in a home folder path are not reported", () => {
  assert.deepEqual(rules("C:\\Users\\<name>\\vault, /Users/username/vault, /home/runner/work, /home/user/project"), []);
  assert.deepEqual(rules("C:\\Users\\%USERNAME% and /home/$USER/x"), []);
});

test("Phone numbers in the Japanese and the international form are reported", () => {
  assert.deepEqual(rules("tel 090-" + "1234-5678"), ["phone"]);
  assert.deepEqual(rules("tel 03-" + "1234-5678"), ["phone"]);
  assert.deepEqual(rules("tel +81 90 " + "1234 5678"), ["phone"]);
  assert.deepEqual(rules("tel +1-202-" + "555-0123"), ["phone"]);
});

test("Dates, versions and other numbers are not phone numbers", () => {
  assert.deepEqual(rules("2026-12-25, 0.1.0, 1.16.0, 2017-2026, 10-20-3000, +1 +2 +3, a-012-345-6789"), []);
});

test("Private keys and tokens are reported", () => {
  assert.deepEqual(rules("-----BEGIN OPENSSH " + "PRIVATE KEY-----"), ["private-key"]);
  assert.deepEqual(rules("-----BEGIN " + "PRIVATE KEY-----"), ["private-key"]);
  assert.deepEqual(rules("token: ghp" + "_" + "a1B2".repeat(9)), ["token"]);
  assert.deepEqual(rules("github" + "_pat_" + "a1B2_".repeat(6)), ["token"]);
  assert.deepEqual(rules("AKIA" + "ABCDEFGHIJKLMNOP"), ["token"]);
  assert.deepEqual(rules("-----BEGIN PUBLIC KEY-----"), []);
});

test("A line with the allow marker is skipped, the other lines are not", () => {
  assert.deepEqual(rules(`contact: ${person} <!-- ${ALLOW_MARKER} -->`), []);
  assert.deepEqual(rules(`# ${ALLOW_MARKER}\ncontact: ${person}`), ["email"]);
});

test("Several findings on one line are all reported", () => {
  assert.deepEqual(rules(person + " /Users/" + "tyamada/x"), ["email", "home-path"]);
});

console.log(`privacy: ${passed} tests passed`);
