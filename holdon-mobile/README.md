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
- **Layers.** Explainable rules and tactics, the earlier linear model, and a new neural text layer (`src/lib/net.js`, one hidden layer over word and character n-grams, about 0.7 MB, offline) that also reads Pidgin, Hausa, Yoruba and Igbo. `aether.js` investigates several evidence items together.
- **Training data.** About 1,500 written messages (`data/train`) plus generated ones. All of it is AI-written or template-generated. There is no real labelled data.
- **Sealed test** (`data/sealed.jsonl`, 182 messages written by a separate AI that did not see the code; not used for training or tuning):

| | Scams raising an alarm | Honest messages alarmed |
|---|---|---|
| Previous engine | 20% | 3 of 91 |
| This version | 78% | 1 of 91 |

  Igbo is weakest (43% alarm). Per-language groups are only about 14 messages, so treat them as rough. The test and training text share an AI author style, so real-world results will likely be lower.
- **Fairness audit** (`node tools/fairness.js`): average 0.2% of honest messages alarmed, worst group 1.3%. Honest employers, friends and informal sellers are all near zero alarms, but many honest sellers (80%) and employers (14%) still get the gentle "verify first" note. Igbo scam catch is still weak (about 43% alarm on a tiny sample). The audit's honest wording overlaps in style with training text, so real traffic will do worse.
- **Retrain:** `node tools/make_dataset.js && python3 tools/train_net.py data/dev.jsonl && node tools/build_web.js`, then copy the changed files to the cloud with `node ../holdon-cloud/scripts/sync.js`.
- **Improving it for real:** collect real reported messages with consent, have native speakers check the Hausa, Yoruba and Igbo text, and test on a new sealed set each time.
- **Not updated:** the older browser extension, root `index.html` and Android prototype still use the old rules-only engine.

## Cloud (optional, free)
`../holdon-cloud` is the server: community reputation, automatic discovery of new campaigns and a telecom API. HoldOn is free: no plans, quotas or payments. In the app, Shield > Community protection connects to it (off by default).

## What else is in here
- **File scanner (Check > File).** Reads a file's real type from its bytes, looks inside archives and documents, and flags programs disguised as documents, macros, password-protected archives, hidden PDF actions and malicious scripts. Static and on-device; a clean result is not proof of safety. It cannot clean other apps or scan device memory (the phone's operating system forbids that).
- **Notifications and guards.** Local alerts for scam radar (new campaigns the community sees), an opt-in clipboard guard that checks what you just copied, and a test alert. Android can also watch other apps' notifications through the native shield. The app cannot run in the background on iPhone without Apple's rules, so alerts appear when you open the app and, on Android, through the native shield.
- **Evidence pack and takedown (on any alarm).** One tap builds a redacted evidence pack with a SHA-256 fingerprint for your bank or the police, and, with community protection on, drafts a takedown report for the scam site's registrar and host.
- **Robustness.** `node tools/redteam.js` attacks the detector with 11 evasion tricks (look-alike letters, hidden characters, leetspeak, spaced letters, synonyms, padding, defanged links, emoji noise, odd casing, reordering, number words). A normalisation layer plus augmented training raised alarm retention from 78% to 96% (and 100% for any notice).
- **Speed.** `node tools/bench.js`: about 2,500 new messages a second on one core (median 0.2 ms), and 278,000 a second for repeated text, which is what scam campaigns send.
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
- Replace the OpenPhish feed in `native/android/Util.kt` and the extension with a licensed source if its licence does not allow your use.
- Have native speakers review the Pidgin strings, then add Hausa, Yoruba, Igbo, French and Swahili in `src/lib/i18n.js`.
- Confirm every phone number and website in `src/lib/help.js` against the official source.
- Never log or upload message text. Keep that promise in your privacy policy.
