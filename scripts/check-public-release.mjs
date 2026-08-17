import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });

const files = git("ls-files", "--cached", "--others", "--exclude-standard", "-z")
  .split("\0")
  .filter(Boolean);

const requiredFiles = [
  "README.md",
  "LICENSE",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "SECURITY.md",
  ".env.example",
  "docs/assets/stack-trail-cover.jpg",
];

const textExtensions = new Set([
  ".css",
  ".example",
  ".html",
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".mjs",
  ".ts",
  ".tsx",
  ".txt",
  ".yaml",
  ".yml",
]);

const secretPatterns = [
  ["OpenAI 风格密钥", /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g],
  ["GitHub 访问令牌", /\b(?:github_pat_[A-Za-z0-9_]{20,}|gh[oprsu]_[A-Za-z0-9]{20,})\b/g],
  ["AWS Access Key", /\bAKIA[0-9A-Z]{16}\b/g],
  ["私钥文件内容", /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/g],
  ["Bearer 令牌", /\bBearer\s+[A-Za-z0-9._~-]{24,}\b/gi],
];

const personalPathPatterns = [
  ["Windows 用户绝对路径", /[A-Z]:\\Users\\[^\\\s"']+/gi],
  ["macOS 用户绝对路径", /\/Users\/[^/\s"']+/g],
  ["Linux 用户绝对路径", /\/home\/[^/\s"']+/g],
];

const directEmailPattern = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const allowedEmailDomains = new Set(["example.com", "users.noreply.github.com"]);
const problems = [];

for (const required of requiredFiles) {
  if (!files.includes(required)) problems.push(`${required}: 缺少公开仓库必需文件`);
}

for (const file of files) {
  const normalized = file.replaceAll("\\", "/");
  const base = path.posix.basename(normalized);
  const lower = normalized.toLowerCase();

  if ((base === ".env" || (base.startsWith(".env.") && !base.endsWith(".example"))) && base !== ".env.example") {
    problems.push(`${normalized}: 不应跟踪真实环境配置`);
  }
  if ([".key", ".pem", ".p12", ".pfx"].some((extension) => lower.endsWith(extension))) {
    problems.push(`${normalized}: 不应跟踪证书或私钥文件`);
  }

  const extension = path.posix.extname(lower);
  if (!textExtensions.has(extension) && ![".gitignore", ".gitattributes"].includes(base)) continue;

  const fullPath = path.join(root, normalized);
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).size > 2_000_000) continue;
  const content = fs.readFileSync(fullPath, "utf8");

  for (const [label, pattern] of [...secretPatterns, ...personalPathPatterns]) {
    pattern.lastIndex = 0;
    if (pattern.test(content)) problems.push(`${normalized}: 命中${label}`);
  }

  directEmailPattern.lastIndex = 0;
  const emails = content.match(directEmailPattern) ?? [];
  const unapprovedEmails = emails.filter((email) => !allowedEmailDomains.has(email.split("@")[1].toLowerCase()));
  if (unapprovedEmails.length > 0) problems.push(`${normalized}: 包含需要人工确认的直接邮箱`);
}

if (problems.length > 0) {
  console.error("公开前检查失败：");
  for (const problem of [...new Set(problems)]) console.error(`- ${problem}`);
  process.exitCode = 1;
} else {
  console.log(`公开前检查通过：已检查 ${files.length} 个待提交或已跟踪文件，未发现常见凭证、个人路径或直接邮箱。`);
  console.log("提示：Git 作者姓名与邮箱属于提交历史元数据，仍需在首次公开前单独人工确认。");
}
