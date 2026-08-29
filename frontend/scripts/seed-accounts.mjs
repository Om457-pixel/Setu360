/**
 * Builds the full SETU360_USERS value: one ULB Commissioner account per
 * municipality, plus the state administrator, the audit cell and the read-only
 * guest. Prints the credential table and the env line.
 *
 *   node scripts/seed-accounts.mjs > accounts.txt
 *
 * Passwords are shown once here and stored only as PBKDF2-SHA256 hashes.
 * Keep the output out of git.
 */
import { webcrypto } from "node:crypto";

const ITERATIONS = 210_000;
const encoder = new TextEncoder();

async function hashPassword(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await webcrypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    key,
    256,
  );
  const b64 = (bytes) => Buffer.from(bytes).toString("base64");
  return `pbkdf2$sha256$${ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}

/** id, short name, login slug. Slugs stay stable so credentials can be printed. */
const ULBS = [
  ["mh-mcgm", "Mumbai", "mumbai"],
  ["mh-pmc", "Pune", "pune"],
  ["mh-nmc-nagpur", "Nagpur", "nagpur"],
  ["mh-tmc", "Thane", "thane"],
  ["mh-pcmc", "Pimpri-Chinchwad", "pimpri"],
  ["mh-nmc-nashik", "Nashik", "nashik"],
  ["mh-csmc", "Ch. Sambhajinagar", "sambhajinagar"],
  ["mh-nmmc", "Navi Mumbai", "navimumbai"],
  ["mh-smc-solapur", "Solapur", "solapur"],
  ["mh-kmc-kolhapur", "Kolhapur", "kolhapur"],
  ["mh-smkmc-sangli", "Sangli-Miraj-Kupwad", "sangli"],
  ["mh-amc-amravati", "Amravati", "amravati"],
  ["mh-jmc-jalgaon", "Jalgaon", "jalgaon"],
  ["mh-lmc-latur", "Latur", "latur"],
  ["mh-anmc-ahmednagar", "Ahilyanagar", "ahilyanagar"],
  ["mh-cmc-chandrapur", "Chandrapur", "chandrapur"],
  ["mh-mc-ratnagiri", "Ratnagiri", "ratnagiri"],
  ["mh-mc-baramati", "Baramati", "baramati"],
  ["mh-mc-chiplun", "Chiplun", "chiplun"],
];

/** Keeps existing accounts working; do not change these three. */
const FIXED = [
  {
    username: "admin",
    displayName: "Team VisionX",
    role: "State Administrator",
    password: "Setu360@VisionX2026",
  },
  {
    username: "auditor.mh",
    displayName: "State Audit Cell",
    role: "Auditor",
    password: "Audit@Setu360-2026",
  },
  {
    username: "guest.demo",
    displayName: "Guest (read-only)",
    role: "Viewer",
    password: Buffer.from(webcrypto.getRandomValues(new Uint8Array(24))).toString("base64url"),
  },
];

const records = [];
const table = [];

for (const account of FIXED) {
  records.push({
    username: account.username,
    displayName: account.displayName,
    role: account.role,
    passwordHash: await hashPassword(account.password),
  });
  table.push([account.username, account.password, account.role, "—"]);
}

for (const [id, shortName, slug] of ULBS) {
  const username = `commissioner.${slug}`;
  const password = `${slug.charAt(0).toUpperCase()}${slug.slice(1)}@Setu360-2026`;
  records.push({
    username,
    displayName: `${shortName} Commissioner`,
    role: "ULB Commissioner",
    municipalityId: id,
    passwordHash: await hashPassword(password),
  });
  table.push([username, password, "ULB Commissioner", `${shortName} (${id})`]);
}

const width = (index) => Math.max(...table.map((row) => row[index].length));
const widths = [0, 1, 2, 3].map(width);
console.log(
  ["USERNAME", "PASSWORD", "ROLE", "SCOPE"]
    .map((head, index) => head.padEnd(widths[index]))
    .join("  "),
);
console.log(widths.map((w) => "-".repeat(w)).join("  "));
for (const row of table) {
  console.log(row.map((cell, index) => cell.padEnd(widths[index])).join("  "));
}

console.log("");
console.log(`SETU360_USERS=${JSON.stringify(records)}`);
