#!/usr/bin/env bash
# Runs the UI smoke tests in a small simulated React Native environment. No device needed.
set -e
cd "$(dirname "$0")"
node convert.js
NODE_PATH="$PWD/mocks/node_modules" node harness.js
