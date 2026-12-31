#!/bin/bash
set -eu
cd "$(dirname "$0")"
case ${1:-} in
  ''|--demo|--check|--check-optimized|install) ;;
  *) echo "Usage: menubar/build.sh [--demo|--check|--check-optimized|install]" >&2; exit 1 ;;
esac
if ! xcrun --find swiftc >/dev/null 2>&1; then
  echo "Run xcode-select --install first." >&2
  exit 1
fi
node=$(command -v node) || { echo "Install Node 22.15 or later first." >&2; exit 1; }
mkdir -p build/cache
stage=$(mktemp -d build/build.XXXXXXXX)
trap 'rm -rf "$stage"' EXIT
sources=()
for file in app/*.swift; do
  [[ $file == app/main.swift ]] || sources+=("$file")
done

bundle() {
  local name=$1 id=$2 folder="$stage/$1.app/Contents"
  mkdir -p "$folder/MacOS" "$folder/Resources"
  swiftc -swift-version 5 -target "$(uname -m)-apple-macosx15.0" -module-cache-path build/cache \
    "$3" "$4" ${sources[@]+"${sources[@]}"} -o "$folder/MacOS/$name"
  cp ../web/icon.svg "$folder/Resources/"
  "$node" --input-type=module - "$name" "$id" <<'JS' | plutil -convert xml1 -o "$folder/Info.plist" -
import { places, programs } from '../src/login/places.js'
import { version } from '../src/cli.js'
const [, , name, id] = process.argv
const { node, app } = programs(places())
console.log(JSON.stringify({
  CFBundleName: name, CFBundleExecutable: name, CFBundleIdentifier: id,
  CFBundleShortVersionString: version(), CFBundleVersion: version(), CFBundlePackageType: 'APPL',
  LSMinimumSystemVersion: '15.0', LSUIElement: true,
  NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
  Node: node, AgentTales: app
}))
JS
  codesign -s - "$stage/$name.app"
  if [[ -e build/$name.app ]]; then mv "build/$name.app" "$stage/$name.old"; fi
  mv "$stage/$name.app" build/
}
bundle AgentTales dev.agenttales.menubar -O app/main.swift
case ${1:-} in
  --check) bundle AgentTalesCheck dev.agenttales.menubar.check -Onone check/main.swift ;;
  --check-optimized) bundle AgentTalesCheck dev.agenttales.menubar.check -O check/main.swift ;;
  --demo) open -n build/AgentTales.app --args --demo ;;
  install)
    mkdir -p "$HOME/Applications"
    app="$HOME/Applications/AgentTales.app"
    if [[ -e $app ]]; then
      [[ $(plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist") == dev.agenttales.menubar ]] ||
        { echo "Something else is at $app." >&2; exit 1; }
      while read -r pid path; do
        [[ $path == "$app/Contents/MacOS/AgentTales" ]] || continue
        kill -TERM "$pid"
        for ((i=0; i<50; i++)); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
        if kill -0 "$pid" 2>/dev/null; then echo "Quit $app first." >&2; exit 1; fi
      done < <(ps -axww -o pid=,comm=)
      mv "$app" "$stage/previous.app"
    fi
    cp -R build/AgentTales.app "$app"
    open -g "$app" ;;
  *) echo "$PWD/build/AgentTales.app" ;;
esac
