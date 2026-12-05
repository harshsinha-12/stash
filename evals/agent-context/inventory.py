"""Inventory tracked prose and record an explicit basis for each triage label."""

from pathlib import PurePosixPath
import re
import subprocess


DOC_SUFFIXES = {".md", ".mdc", ".mdx", ".rst", ".adoc", ".txt"}
RULE_FILES = {".cursorrules", ".windsurfrules", ".clinerules", "README", "LICENSE"}
RULE_DIRS = (
    ".cursor/rules/", ".agents/skills/", ".claude/skills/", ".claude/rules/",
    ".codex/skills/", ".github/agents/", ".github/instructions/", ".github/prompts/",
)


def git(repo, *args):
    return subprocess.check_output(["git", *args], cwd=repo)


def document(path):
    parts = PurePosixPath(path)
    return (
        parts.suffix.lower() in DOC_SUFFIXES
        or parts.name in RULE_FILES
        or any(f"/{prefix}" in f"/{path}" for prefix in RULE_DIRS)
        or (path.startswith("docs/") and parts.suffix == ".html")
    )


def tracked_documents(repo, revision):
    return [
        name for name in git(repo, "ls-tree", "-r", "-z", "--name-only", revision).decode().split("\0")
        if name and document(name)
    ]


# Cite the executable implementation only when the match is specific enough to
# be reviewed. A claim with no confirmed counterpart stays a judgment candidate.
RULES = (
    (r"no (?:back.end|secrets)|secrets at all", "mechanical", ".github/workflows/ci.yml", "CI builds and exercises a keyless app"),
    (r"\b(?:npm ci|npm run lint|npm run typecheck|npm test|npm run build)\b", "restates", "package.json", "Pinned package scripts and CI steps"),
    (r"generated types.{0,45}(?:current|up.to.date|check)|db:types:check", "mechanical", ".github/workflows/ci.yml", "The generated database types check runs against local Supabase"),
    (r"prevent.{0,35}(?:cross.user|cross.tenant)|two users.{0,85}(?:mutate|read)|tenant isolation", "mechanical", "supabase/tests/database/02_user_isolation.test.sql", "Cross-owner pgTAP tests"),
    (r"\b(?:normalized_url|unique per user)\b", "restates", "supabase/migrations/20261203174041_stage1a_library.sql", "Library schema and user-scoped URL index"),
    (r"Zod|env.{0,60}(?:validat|public\.ts)", "mechanical", "src/lib/env/env.test.ts", "Env boundary tests; runtime access can also be linted"),
    (r"open.redirect|reject.{0,60}redirect", "mechanical", "src/lib/auth/routes.test.ts", "Auth redirect tests"),
    (r"auth.{0,55}(?:origin|NEXT_PUBLIC_SITE_URL)", "mechanical", "src/lib/auth/origin.test.ts", "Auth origin tests"),
    (r"reject.{0,65}(?:credentials|malformed url)", "mechanical", "src/lib/url.test.ts", "Saveable URL validation tests"),
)

EDITORIAL = (
    r"\b(?:proposed|hypothesis|planned|future work|trade.off|rationale|why|"
    r"pilot|requires approval|do not assume|not verified|consent|current provider)\b"
)


def classification(path, claim, paths):
    if path.startswith("docs/") and re.search(EDITORIAL, claim, re.I):
        return "judgment", "Product intent, rationale, uncertainty or an external precondition"
    for pattern, label, implementation, reason in RULES:
        if implementation in paths and re.search(pattern, claim, re.I):
            return label, f"{implementation} — {reason}"
    return "judgment", "Review candidate. No verified executable equivalent in this pass"


def claim_units(text):
    """Yield paragraphs, list items, table rows and examples with source lines."""
    pending = []
    start = 1
    fenced = False
    for line_number, line in enumerate(text.splitlines(), 1):
        fence = bool(re.match(r"^\s*(?:```|~~~)", line))
        new_item = re.match(r"^\s*(?:#{1,6}\s|[-+*]\s|\d+\.\s|\|)", line)
        if (not fenced and (not line.strip() or new_item or fence)) and pending:
            yield start, line_number - 1, "\n".join(pending)
            pending = []
        if fence:
            fenced = not fenced
        if line.strip() or fenced:
            if not pending:
                start = line_number
            pending.append(line)
    if pending:
        yield start, line_number, "\n".join(pending)


def inventory(repo, revision):
    paths = set(git(repo, "ls-tree", "-r", "-z", "--name-only", revision).decode().rstrip("\0").split("\0"))
    result = []
    for path in sorted(filter(document, paths)):
        content = git(repo, "show", f"{revision}:{path}")
        claims = []
        for start, end, claim in claim_units(content.decode("utf-8", "replace")):
            if re.fullmatch(r"[| :\-]+", claim):
                continue
            label, reason = classification(path, claim, paths)
            claims.append({"start": start, "end": end, "text": claim, "class": label, "reason": reason})
        result.append({"path": path, "bytes": len(content), "claims": claims})
    return result
