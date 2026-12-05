# Stash agent context evaluation

The [registered protocol](protocol.json) tests one Stage 2 capture task against a baseline where the URL identity helper is missing. Use the [scorecard](results.json) to inspect the observed outcomes. The project also includes a copy of the portable [high-agency skill](../../.agents/skills/high-agency/SKILL.md).

Use Python 3.12 or newer, Node 22, a Git client with SHA-256 support, and a signed-in Codex CLI with the two registered models. Fetch dependencies into a disposable cache before starting the workers.

```sh
stash_eval_dir=$(mktemp -d)
npm ci --cache "$stash_eval_dir/npm-cache"
python3 -B evals/agent-context/run.py prepare "$stash_eval_dir/runs" --registration <protocol-commit>
npm_config_cache="$stash_eval_dir/npm-cache" python3 -B evals/agent-context/run.py solve "$stash_eval_dir/runs" --jobs 3
python3 -B evals/agent-context/run.py score "$stash_eval_dir/runs" --jobs 3
python3 -B evals/agent-context/run.py judge "$stash_eval_dir/runs" --jobs 3
python3 -B evals/agent-context/report.py "$stash_eval_dir/runs" /path/to/report.html --review /path/to/access-review.json
```

Run scoring with network access blocked because it executes candidate code. Each run starts at a clean one-commit snapshot. The harness installs the same locked dependencies offline and checks the invariant that all non-document Git blobs match. The compiled URL probes run alongside candidate tests and the frozen original URL tests. The judge receives stripped diffs and compiled outputs in a different order.

Audit worker command inputs and outputs for reads outside the treatment, including installed framework docs. Keep raw traces private. The review file accepts a list of audited sample IDs in `reviewed`, contaminated IDs in `invalid`, an audit summary in `notes`, and an optional `reads` map to correct detected source reads. The report requires all nine samples to be auditable before it selects guidance.

The first comparison selected minimal guidance. Full context scored 7/10 at the median, domain-only 10/10 and minimal 9/10. The extra point from domain-only did not meet the registered two-point threshold. Keep the Next.js-managed root and use the portable skill on demand.

The tracked text inventory identifies candidate restatements and enforceable claims using code references. Other units remain in the judgment or unverified bucket. A small URL task supplies evidence about default context for that task. Vendor skill instructions, product decisions, release notes and database work have independent uses.
