#!/usr/bin/env bash
set -euo pipefail

execution_file="$1"
marker="<!-- claude-code-review -->"
body_file="$(mktemp)"

result="$(jq -c '[.[] | select(.type == "result")] | last // empty' "$execution_file")"
if [ -z "$result" ]; then
  echo "The execution file has no result message." >&2
  exit 1
fi

model="$(jq -r '[.[] | select(.type == "system" and .subtype == "init")] | first | .model // "unknown model"' "$execution_file")"

{
  echo "$marker"
  jq -r '.result // "The review ended without a result."' <<<"$result"
  echo
  echo "---"
  jq -r --arg model "$model" --arg sha "${HEAD_SHA:0:7}" --arg run "$RUN_URL" '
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
} >"$body_file"

previous="$(gh api "repos/$REPO/issues/$PR_NUMBER/comments" --paginate \
  --jq ".[] | select(.user.login == \"github-actions[bot]\" and (.body | startswith(\"$marker\"))) | .id" | tail -n 1)"

if [ -n "$previous" ]; then
  gh api --method PATCH "repos/$REPO/issues/comments/$previous" -F body=@"$body_file" --silent
else
  gh api --method POST "repos/$REPO/issues/$PR_NUMBER/comments" -F body=@"$body_file" --silent
fi
