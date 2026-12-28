#!/usr/bin/env bash
# Rebuild the OPTIONAL full SQLite lexicon (~122 MB, not shipped in the zip) from the bundled Open English WordNet 2024 source (CC BY 4.0).
# Needs python3 only (stdlib). Output: data/lang/lexicon/holdon_lexicon.sqlite. Used by the cloud service and lexicon_full tests; the on-device app does not need it.
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC=data/lang/source/english-wordnet-2024.xml.gz
[ -f "$SRC" ] || { echo "missing $SRC (download from https://en-word.net/ , CC BY 4.0)"; exit 1; }
python3 -I tools/lang/build_lexicon.py "$SRC"
ls -l data/lang/lexicon/holdon_lexicon.sqlite
