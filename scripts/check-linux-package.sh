#!/usr/bin/env bash
# Checks the built .deb and AppImage: installs the package, then starts both to see that each opens its window.
# Meant for a CI runner: it installs the package and, for the AppImage, relaxes an AppArmor setting.
set -euo pipefail

deb=$(ls out/make/deb/x64/*.deb)
appimage=$(ls out/make/AppImage/x64/*.AppImage)

depends=$(dpkg-deb --field "$deb" Depends)
echo "Depends: $depends"
grep -q libgomp1 <<< "$depends"
grep -q pulseaudio-utils <<< "$depends"

# Without this Chromium's sandbox, and so the app, does not start on Ubuntu 23.10 and newer
sandbox=$(dpkg-deb --contents "$deb" | grep 'chrome-sandbox$')
echo "$sandbox"
grep -q '^-rws.* root/root ' <<< "$sandbox"

# Usage: opens_window <port> <command>...
opens_window() {
    local port=$1
    shift
    setsid xvfb-run --auto-servernum "$@" --remote-debugging-port="$port" > app.log 2>&1 &
    local group=$!
    local opened=no
    for _ in $(seq 60); do
        if curl -sf "http://127.0.0.1:$port/json" | grep -q 'index.html'; then
            opened=yes
            break
        fi
        sleep 1
    done
    kill -- "-$group" 2> /dev/null || true
    if [ "$opened" != yes ]; then
        echo "No window from: $*"
        cat app.log
        return 1
    fi
    echo "Window opened: $*"
}

sudo apt-get install -y "./$deb"
opens_window 9333 cheating-daddy

# An AppImage cannot carry the privileged sandbox helper, so it needs unprivileged user namespaces
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
chmod +x "$appimage"
APPIMAGE_EXTRACT_AND_RUN=1 opens_window 9334 "./$appimage"
