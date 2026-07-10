#!/data/data/com.termux/files/usr/bin/bash
set -e

cd "$(dirname "$0")/../project"
printf "\nStarting CrestarLink on http://127.0.0.1:3000\n"
node server.js
