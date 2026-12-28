# HoldOn language data: record schema

One JSON object per line (`.jsonl`). Required fields:

| field | meaning |
|---|---|
| `id` | unique string, `<agent>-<number>` |
| `group` | string. Messages that are paraphrases / variants of the same underlying scam or situation share one group; unrelated messages never do. Splits are made by group. |
| `x` | the message text exactly as a person would send it |
| `y` | `"scam"` or `"legit"` |
| `cat` | category key from `overlay/src/lib/lang/taxonomy.json` (`scam_categories` for scam, `legit_categories` for legit) |
| `lang` | `en`, `en-ng`, `pcm`, `ha`, `yo`, `ig` or `mixed` |
| `channel` | one of the taxonomy channels |
| `acts` | list of act keys from the taxonomy that the message performs (multi-label, may be empty only for pure small talk) |
| `src` | provenance, e.g. `ai_written:agentname:2026-12-20` |

Conversations (`*.conv.jsonl`): `{id, group, turns:[{from:"them"|"me"|"system", x}], y, cat, lang, acts_by_turn:[[...]...], src}`.
No real personal data, ever. Numbers, names and accounts are invented. Scam links use invented domains.
