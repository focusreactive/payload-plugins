#!/usr/bin/env bash
set -euo pipefail

# The review text is model output that may quote untrusted pull request content. Break @mentions,
# links, images, remote-loading HTML and token-shaped strings before it is posted.
inert='
  gsub("@(?=[A-Za-z0-9_])"; "@\u200b")
  | gsub("\\]\\("; "]\u200b(")
  | gsub("(?<![^\n])(?<head> {0,3}\\[[^\\]]+\\]):"; "\(.head)\u200b:")
  | gsub("(?<scheme>[A-Za-z][A-Za-z0-9+.-]*):(?=//)"; "\(.scheme):\u200b")
  | gsub("(?<![A-Za-z0-9.])(?<www>www)\\."; "\(.www)\u200b.")
  | gsub("<(?=/?(?:a|audio|embed|form|iframe|img|input|link|object|picture|script|source|style|svg|video)\\b)"; "&lt;"; "i")
  | gsub("sk-ant-[A-Za-z0-9_-]+|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}"; "[redacted]")
'

execution_file="${1:-}"
marker="<!-- claude-code-review -->"
body_file="$(mktemp)"
commit="${HEAD_SHA:0:7}"

result=""
if [ -n "$execution_file" ] && [ -s "$execution_file" ]; then
  result="$(jq -c '[.[] | select(.type == "result")] | last // empty' "$execution_file")"
fi

reviewed="false"
if [ -n "$result" ]; then
  reviewed="$(jq -r '(.subtype == "success" and (.is_error | not) and ((.result // "") != ""))' <<<"$result")"
fi

# The action passes without a run when the workflow file differs from the default branch.
if [ "$reviewed" != "true" ] && [ "$REVIEW_OUTCOME" = "success" ] && [ -z "$result" ]; then
  echo "The review did not run, nothing to post."
  exit 0
fi

{
  echo "$marker"
  if [ "$reviewed" = "true" ]; then
    jq -r ".result | $inert" <<<"$result"
  else
    echo "## Claude review: did not finish"
    echo "The review of commit \`$commit\` ended without a result, so this pull request is not reviewed. Rerun the job or read the [run]($RUN_URL)."
  fi
  echo
  echo "---"
  if [ -n "$result" ]; then
    model="$(jq -r '[.[] | select(.type == "system" and .subtype == "init")] | first | .model // "unknown model"' "$execution_file")"
    jq -r --arg model "$model" --arg sha "$commit" --arg run "$RUN_URL" '
      def thousands: if . >= 1000 then "\((. / 100 | round) / 10)k" else tostring end;
      def seconds: (. / 1000 | round) as $s
        | if $s >= 60 then "\($s / 60 | floor)m \($s % 60)s" else "\($s)s" end;
      (.usage // {}) as $u
      | (($u.input_tokens // 0) + ($u.cache_creation_input_tokens // 0) + ($u.cache_read_input_tokens // 0)) as $in
      | [
          $model,
          ((.duration_ms // 0) | seconds),
          "\(.num_turns // 0) turns",
          "\($in | thousands) tokens in (\(($u.cache_read_input_tokens // 0) | thousands) from cache), \(($u.output_tokens // 0) | thousands) out",
          "$\((.total_cost_usd // 0) * 100 | round / 100) at API prices",
          "commit \($sha)",
          "[run](\($run))"
        ]
      | "<sub>" + join(" · ") + "</sub>"
    ' <<<"$result"
  else
    echo "<sub>commit $commit · [run]($RUN_URL)</sub>"
  fi
} >"$body_file"

previous="$(gh api "repos/$REPO/issues/$PR_NUMBER/comments" --paginate \
  --jq ".[] | select(.user.login == \"github-actions[bot]\" and (.body | startswith(\"$marker\"))) | .id" | tail -n 1)"

if [ -n "$previous" ]; then
  gh api --method PATCH "repos/$REPO/issues/comments/$previous" -F body=@"$body_file" --silent
else
  gh api --method POST "repos/$REPO/issues/$PR_NUMBER/comments" -F body=@"$body_file" --silent
fi

[ "$reviewed" = "true" ]
