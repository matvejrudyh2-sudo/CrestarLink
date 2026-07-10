#!/data/data/com.termux/files/usr/bin/bash
set -e

cd "$(dirname "$0")/.."

printf "\n== CrestarLink Termux setup ==\n"
pkg update -y
pkg install -y nodejs git python make clang

cd project
if [ ! -f config.json ]; then
  cp config.example.json config.json
  printf "\nCreated project/config.json from config.example.json.\n"
  printf "Edit it before starting: nano project/config.json\n"
fi

npm install
printf "\nSetup complete. Start with:\n  bash scripts/termux-start.sh\n"
