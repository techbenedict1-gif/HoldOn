# Continuation notes
Completed: see docs/LANGUAGE_ENGINE.md. Tests: tests/lang 36/36, existing suites unchanged.
Changed existing files: holdon-cloud/server.js (+1 route /v1/language), holdon-cloud/scripts/sync.js (+language copy). Nothing else existing was modified.
Next tasks, in order: (1) obtain real, consented, labelled messages and re-split with tools/lang/data_tools.js; (2) author gold POS/intent data to measure syntax.js and the act detector; (3) raise act recall (23% of English scams still show no act); (4) Expo JSON-loader adapter; (5) native-speaker review of ha/yo/ig lists; (6) Wiktionary/ConceptNet ingestion where the network allows.
Resume: `cd holdon-mobile && node --test tests/lang/lang.test.js`
