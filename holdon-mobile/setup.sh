#!/usr/bin/env bash
# Usage: ./setup.sh [project-name]      Creates a fresh Expo project and installs HoldOn into it.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; NAME="${1:-holdon}"
npx create-expo-app@latest "$NAME" --yes
cd "$NAME"
rm -rf app src/app components hooks constants scripts app-example
mkdir -p src native plugins
cp -R "$HERE/overlay/src/." src/
cp -R "$HERE/tools" ./tools && cp -R "$HERE/data" ./data && cp -R "$HERE/native/." native/ && cp "$HERE"/plugins/* plugins/
npx expo install react-native-svg @react-native-async-storage/async-storage expo-camera expo-clipboard expo-crypto expo-haptics expo-speech expo-status-bar expo-notifications expo-document-picker expo-notifications expo-document-picker @expo/vector-icons react-native-safe-area-context
node tools/patch-config.js
echo "Done. Start with:  cd $NAME && npx expo start"
