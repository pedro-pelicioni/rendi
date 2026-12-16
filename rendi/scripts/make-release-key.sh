#!/usr/bin/env bash
# Creates the key that signs Rendi's release APK and tells Gradle where to find it.
#
# Run it yourself, once, in your own terminal:   bash rendi/scripts/make-release-key.sh
#
# What it does:
#   - makes a keystore in ~/.rendi (outside the repository), with a random password
#   - appends the four RENDI_RELEASE_* lines to ~/.gradle/gradle.properties, readable only by you
#   - prints the key's SHA-256 fingerprint, which is public
# The password is never printed. Nothing is written inside the repository.
#
# Keep a copy of the keystore and of those four lines somewhere safe. Android only accepts an update
# to an installed app when it is signed with the same key, and the Solana dApp Store asks for the same.
set -euo pipefail

KEY_DIR="${RENDI_KEY_DIR:-$HOME/.rendi}"
STORE="$KEY_DIR/rendi-release.jks"
ALIAS="rendi"
PROPS="$HOME/.gradle/gradle.properties"

command -v keytool >/dev/null || { echo "keytool was not found. Install a JDK (17 or newer) and run this again."; exit 1; }

if [ -f "$STORE" ]; then
  echo "A release key already exists at $STORE. Nothing was changed."
  exit 0
fi
if [ -f "$PROPS" ] && grep -q '^RENDI_RELEASE_' "$PROPS"; then
  echo "$PROPS already has RENDI_RELEASE_ lines but $STORE is missing."
  echo "Remove those lines (or restore the keystore) and run this again. Nothing was changed."
  exit 1
fi

mkdir -p "$KEY_DIR" "$(dirname "$PROPS")"
chmod 700 "$KEY_DIR"

# 48 hex characters: nothing that needs escaping in a .properties file.
RENDI_KEY_PASS="$(openssl rand -hex 24)"
export RENDI_KEY_PASS

keytool -genkeypair \
  -storetype PKCS12 -keystore "$STORE" -alias "$ALIAS" \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass:env RENDI_KEY_PASS -keypass:env RENDI_KEY_PASS \
  -dname "CN=Rendi, O=Rendi" >/dev/null 2>&1
chmod 600 "$STORE"

umask 077
touch "$PROPS"
chmod 600 "$PROPS"
{
  echo ""
  echo "# Rendi release signing (added by rendi/scripts/make-release-key.sh)"
  echo "RENDI_RELEASE_STORE_FILE=$STORE"
  echo "RENDI_RELEASE_STORE_PASSWORD=$RENDI_KEY_PASS"
  echo "RENDI_RELEASE_KEY_ALIAS=$ALIAS"
  echo "RENDI_RELEASE_KEY_PASSWORD=$RENDI_KEY_PASS"
} >> "$PROPS"

echo "Release key created: $STORE"
echo "Gradle settings added to: $PROPS"
echo "SHA-256 fingerprint (public):"
keytool -list -v -keystore "$STORE" -alias "$ALIAS" -storepass:env RENDI_KEY_PASS 2>/dev/null | grep 'SHA256:' | sed 's/^[[:space:]]*//'
unset RENDI_KEY_PASS
echo ""
echo "Back up both files. Without them the app cannot be updated under the same name."
