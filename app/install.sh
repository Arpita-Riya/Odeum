#!/bin/sh
# Add Odeum to your application menu (current user only). Undo: sh app/install.sh --remove
DIR="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICONS="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/scalable/apps"
if [ "$1" = "--remove" ]; then
  rm -f "$APPS/odeum.desktop" "$ICONS/odeum.svg"; echo "Odeum removed from the menu."; exit 0
fi
mkdir -p "$APPS" "$ICONS"
chmod +x "$DIR/app/odeum"
cp "$DIR/app/odeum-icon.svg" "$ICONS/odeum.svg"
cat > "$APPS/odeum.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Odeum
Comment=Theatre sound cue player
Exec="$DIR/app/odeum"
Icon=odeum
Terminal=false
Categories=AudioVideo;Audio;Player;
StartupWMClass=Odeum
EOF
update-desktop-database "$APPS" 2>/dev/null
echo "Odeum is in your application menu. Run it from there, or: $DIR/app/odeum"
