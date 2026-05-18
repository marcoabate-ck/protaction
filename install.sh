#!/bin/sh
set -eu

REPOSITORY="${PROTACTION_REPOSITORY:-marcoabate-ck/protaction}"
VERSION="${PROTACTION_VERSION:-latest}"
INSTALL_DIR="${PROTACTION_INSTALL_DIR:-$HOME/.protaction/bin}"
BIN_PATH="$INSTALL_DIR/protaction"

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "protaction install: missing required command: $1" >&2
    exit 1
  }
}

download() {
  url="$1"
  dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$dest"
  elif command -v wget >/dev/null 2>&1; then
    wget -q "$url" -O "$dest"
  else
    echo "protaction install: curl or wget is required" >&2
    exit 1
  fi
}

checksum() {
  file="$1"
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print $1}'
  else
    echo "protaction install: shasum or sha256sum is required" >&2
    exit 1
  fi
}

need_cmd node

node -e "const [major, minor] = process.versions.node.split('.').map(Number); if (major < 22 || (major === 22 && minor < 13)) process.exit(1)" || {
  echo "protaction install: Node.js >=22.13.0 is required" >&2
  exit 1
}

if [ "$VERSION" = "latest" ]; then
  BASE_URL="https://github.com/$REPOSITORY/releases/latest/download"
else
  BASE_URL="https://github.com/$REPOSITORY/releases/download/v$VERSION"
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

download "$BASE_URL/protaction.mjs" "$TMP_DIR/protaction.mjs"
download "$BASE_URL/protaction.mjs.sha256" "$TMP_DIR/protaction.mjs.sha256"

EXPECTED="$(awk '{print $1}' "$TMP_DIR/protaction.mjs.sha256")"
ACTUAL="$(checksum "$TMP_DIR/protaction.mjs")"

if [ "$EXPECTED" != "$ACTUAL" ]; then
  echo "protaction install: checksum verification failed" >&2
  echo "expected: $EXPECTED" >&2
  echo "actual:   $ACTUAL" >&2
  exit 1
fi

mkdir -p "$INSTALL_DIR"
cp "$TMP_DIR/protaction.mjs" "$BIN_PATH"
chmod 0755 "$BIN_PATH"

echo "Protaction installed to $BIN_PATH"
echo "Add this directory to PATH if needed:"
echo "  export PATH=\"$INSTALL_DIR:\$PATH\""
echo ""
echo "Uninstall:"
echo "  rm -f \"$BIN_PATH\""
