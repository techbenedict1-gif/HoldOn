# HoldOn Mobile (React Native + Expo)

Scam and fraud protection for ordinary people and small organisations. Android and iOS. Runs on the phone, no account, no API keys.

## Run it (10 minutes)
```bash
./setup.sh holdon        # creates a fresh Expo project and installs HoldOn into it
cd holdon && npx expo start   # scan the QR code with Expo Go, or press a / i for an emulator
```
No Mac or bash? Do it by hand: `npx create-expo-app@latest holdon`, delete the template `app`, `src/app`, `components`, `hooks`, `constants`, `scripts` folders, copy `overlay/src` into `holdon/src`, copy `tools`, `data`, `native`, `plugins`, then run `npx expo install react-native-svg @react-native-async-storage/async-storage expo-camera expo-clipboard expo-crypto expo-haptics expo-speech expo-status-bar expo-notifications expo-document-picker @expo/vector-icons react-native-safe-area-context` and `node tools/patch-config.js`.

Test without a phone: `bash tests/run.sh` (51 checks across every screen in a simulated React Native environment).

## What is inside
| Tab | What it does |
|---|---|
| Check | Message, link, phone number, QR code, password leak check, "I am on a call" helper. Simple mode: one box, one traffic light, read-aloud, Pidgin. |
| Verify | Job, scholarship, investment and loan offers; "before I pay" and "did they really pay me"; supplier invoice and bank-detail changes; lookalike-domain monitor for your company; verify a person or business; crypto address-poisoning guard. |
| It happened | Triage by what was lost, account recovery pages, where to report by country, report builder, incident log export. |
| Train | Scam quiz (compares your confidence to your score), three interactive scam simulators, 19-scam playbook, family code word. |
| Shield | Protection score, device hardening, native Android shield (optional), risk profile, organisation contacts and shareable team rules, blocklist, text size, language, honest coverage table. |

Every detected scam gets: why it looks suspicious, what the scam does next, how to verify, how to end it safely, and where to report it. HoldOn deliberately does **not** help people contact or confront scammers. That tips them off, can put the user at risk, and is not what shuts scams down. Blocking, reporting and cutting off the money is.

## The model: what is real and what is not
- **Design.** Scam stories are unbounded, but every scam must pull a psychological lever and make an irreversible ask. The generator (`tools/atoms.js`, `tools/corpus_v3.js`) builds 60 story pretexts from levers, asks, multilingual fragments, obfuscation (leetspeak, spaced letters, look-alike letters) and hard legitimate negatives (scary words with no ask, safety warnings, official notices). `tools/train_stream.js` trains a softmax model on **2.4 million streamed examples** (about 4 minutes). `src/lib/tactics.js` finds the lever and the ask directly and explains them.
- **It is synthetic.** I had no real labelled data, so this proves the pipeline and the method, not world-class accuracy. Real labelled messages from your users, operators and banks are the missing ingredient.
- **Unseen stories.** `node tools/leaveout.js` trains on 50 stories and tests on 16 it never saw, using phrasing it never saw. The model caught 96% of scams while wrongly flagging at most 1% of legitimate messages (100% on seen stories). It is a relative measure: the test comes from the same generator.
- **Hand-written messages** (214 messages, four sets, the last one blind), `node tools/eval.js`:

| Level | Scams caught | Legitimate messages wrongly flagged |
|---|---|---|
| Alarm (strong evidence only) | 56% | 0 of 98 |
| Any notice, including the gentle "can't tell, verify" note | 90% | 7 of 98 (gentle) |

The system is deliberately conservative: a false accusation is worse than a missed scam. Only strong evidence can raise an alarm, and community and campaign context from the cloud lifts recall further.
- **Fairness audit** (`node tools/fairness.js`): 1,920 honest messages from 12 groups (informal sellers, crypto traders, friends, Pidgin, French, Spanish and Swahili speakers, faith groups, landlords and lenders, employers, support teams, public notices) in wording the model never trained on: 0.1% raised an alarm and none were blocked. The first version blocked 54% of honest informal sellers, which is why this audit exists. Details: `../holdon-cloud/docs/RESPONSIBLE_AI.md`.
- **Improving it for real:** collect real labelled data (the "It was a scam / It was safe" buttons, operator feedback, the cloud review queue and confirmed campaigns), add it to a `.jsonl` file, retrain, and re-test on a fresh blind set every time. Report recall at a fixed false-positive rate, not just accuracy.

## Cloud and money
`../holdon-cloud` is the server: community reputation, automatic discovery of new campaigns, a telecom API, cost-controlled paid-provider integration and billing. In the app, Shield > Community protection connects to it (off by default) and Plans shows the tiers. See `../holdon-cloud/README.md` and `../holdon-cloud/docs/BUSINESS.md`.


## What else is in here
- **File scanner (Check > File).** Reads a file's real type from its bytes, looks inside archives and documents, and flags programs disguised as documents, macros, password-protected archives, hidden PDF actions and malicious scripts. Static and on-device; a clean result is not proof of safety. It cannot clean other apps or scan device memory (the phone's operating system forbids that).
- **Notifications and guards.** Local alerts for scam radar (new campaigns the community sees), an opt-in clipboard guard that checks what you just copied, and a test alert. Android can also watch other apps' notifications through the native shield. The app cannot run in the background on iPhone without Apple's rules, so alerts appear when you open the app and, on Android, through the native shield.
- **Evidence pack and takedown (on any alarm).** One tap builds a redacted evidence pack with a SHA-256 fingerprint for your bank or the police, and, with community protection on, drafts a takedown report for the scam site's registrar and host.
- **Robustness.** `node tools/redteam.js` attacks the detector with 11 evasion tricks (look-alike letters, hidden characters, leetspeak, spaced letters, synonyms, padding, defanged links, emoji noise, odd casing, reordering, number words). A normalisation layer plus augmented training raised alarm retention from 78% to 96% (and 100% for any notice).
- **Speed.** `node tools/bench.js`: about 2,500 new messages a second on one core (median 0.2 ms), and 278,000 a second for repeated text, which is what scam campaigns send.
- **Does more data help? Does depth help?** `node tools/scaling.js` and `tools/dnn_eval.js` answer with data. AUC on hand-written messages: 0.949 at 100k training examples, 0.956 at 400k, 0.958 at 1.5M, 0.959 at 4M: flat. A deep network (`research/`) scored lower on real messages (AUC 0.924 vs 0.958) because it overfit the synthetic data, so it is NOT used for decisions. The real next gain is real labelled data, not more synthetic data or a bigger network.
- **Train at any scale.** `node tools/train_parallel.js --n 100000000 --workers 8` trains across all cores with checkpoints and resume (about 20 minutes for 100 million on 8 cores). Mix in real data with `--extra data/real.jsonl` (`tools/import_dataset.js` converts public datasets). `tools/active_learning.js` picks which messages a human should label next.

## What no app can do (and what HoldOn does instead)
- **Device-wide access.** iOS and Android sandbox every app. No app can read other apps' files, memory or messages. HoldOn uses what each system lets a security app do.
- **Android (optional native layer, `native/android`):** notification alerts (user grants Notification access), a local DNS filter that blocks scam domains for every app, call screening, and an installed-app audit. Enable with `node tools/patch-config.js --native` and build with `npx expo prebuild` then `npx expo run:android`. It is **untested**, so treat the first build as a debugging session. Google Play needs declarations for the VPN, notification, call screening and app-list permissions.
- **iOS:** no reading of other apps, notifications or SMS. Possible later: a Message Filter extension for unknown senders (`native/ios/MessageFilterExtension.swift`, untested), a Call Directory extension, and Safari protection. These need Xcode targets and an Apple developer account.
- **Deepfakes and fake documents:** no tool can reliably prove a voice, video or ID is fake. HoldOn teaches verification steps instead of claiming detection.
- **Breaches and account takeover inside companies:** detection needs the provider. HoldOn guides recovery and checks leaked passwords.

## Why organisations might adopt it
Surveys from security vendors report that about half of small businesses leave security to an untrained employee or the owner, and few have an incident plan. HoldOn targets that gap: payment-change verification with an audit record, lookalike-domain checks, shareable rules and staff drills, one-tap contacts to your IT lead and bank, and no data leaving the phone (easy privacy review). Large buyers will next ask for: an admin console and managed config push (MDM), SSO, a managed threat feed with a commercial licence (the free OpenPhish feed is non-commercial), a security audit, and uptime guarantees. Those are the roadmap, not features today.

## Before you publish
- Replace the OpenPhish feed in `native/android/Util.kt` and the extension with a licensed source if you earn money.
- Have native speakers review the Pidgin strings, then add Hausa, Yoruba, Igbo, French and Swahili in `src/lib/i18n.js`.
- Confirm every phone number and website in `src/lib/help.js` against the official source.
- Never log or upload message text. Keep that promise in your privacy policy.
