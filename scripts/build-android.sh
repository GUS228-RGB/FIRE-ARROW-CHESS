#!/bin/sh
# Gera o APK de depuração do MARIA OPEN SERVER (hospeda torneios no Android) pelo terminal.
# Requer: Node.js 22.5+, Java 17 (JDK), internet e o Android SDK (veja abaixo).
# Uso:   sh scripts/build-android.sh            (APK do servidor)
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRV="$ROOT/apps/server"
die() { echo "ERRO: $*" >&2; exit 1; }

command -v node >/dev/null || die "Node.js não encontrado."
command -v java >/dev/null || die "Java não encontrado. Instale o JDK 17:  sudo apt install openjdk-17-jdk"
JV="$(java -version 2>&1 | grep -m1 ' version "' | sed 's/[^"]*"\([0-9]*\).*/\1/')"
[ "${JV:-0}" -ge 17 ] || die "É preciso Java 17 ou mais novo (atual: ${JV:-?})."

# Android SDK: usa ANDROID_HOME/ANDROID_SDK_ROOT ou instala as ferramentas de linha de comando em ~/Android/Sdk
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
SDKM="$SDK/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$SDKM" ]; then
  echo "• Android SDK não encontrado em $SDK. Baixando as ferramentas de linha de comando…"
  command -v curl >/dev/null && command -v unzip >/dev/null || die "Preciso de curl e unzip:  sudo apt install curl unzip"
  mkdir -p "$SDK/cmdline-tools"
  T="$(mktemp -d)"
  curl -fL -o "$T/cmdline.zip" "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip" \
    || die "Falha ao baixar. Baixe 'Command line tools' em https://developer.android.com/studio#command-tools, extraia em $SDK/cmdline-tools/latest"
  unzip -q "$T/cmdline.zip" -d "$T" && mv "$T/cmdline-tools" "$SDK/cmdline-tools/latest" && rm -rf "$T"
fi
export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"
echo "• Aceitando licenças e instalando plataforma, build-tools, CMake e NDK…"
yes | "$SDKM" --licenses >/dev/null 2>&1 || true
"$SDKM" "platforms;android-35" "build-tools;35.0.0" "cmake;3.22.1" "ndk;27.0.12077973"

echo "• Testes do servidor…"
( cd "$SRV" && npm test )
echo "• Baixando libnode e sql.js…"
( cd "$SRV" && node android/scripts/prepare.js )
echo "• Compilando o APK…"
( cd "$SRV/android" && chmod +x gradlew && ./gradlew assembleDebug --stacktrace )

APK="$SRV/android/app/build/outputs/apk/debug/app-debug.apk"
[ -f "$APK" ] || die "O APK não foi gerado. Veja a mensagem de erro acima."
mkdir -p "$ROOT/dist"; cp "$APK" "$ROOT/dist/maria-open-server.apk"
echo "Pronto: $ROOT/dist/maria-open-server.apk"
echo "Instalar no celular (depuração USB):  adb install -r $ROOT/dist/maria-open-server.apk"
