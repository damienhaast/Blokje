#!/bin/bash
# Rendert de app-iconen uit één vorm. Nodig: Google Chrome.
cd "$(dirname "$0")/.."; C="/c/Program Files/Google/Chrome/Application/chrome.exe"
A='<rect x="6.5" y="6.5" width="5.8" height="13" rx="2.2" fill="#fff"/><rect x="13.7" y="13.7" width="5.8" height="5.8" rx="2.2" fill="#fff"/>'
echo "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'><path d='M0 13C0 3 3 0 13 0s13 3 13 13-3 13-13 13S0 23 0 13z' fill='#17181b'/>$A</svg>" > public/icon.svg
T=$(mktemp -d)
r(){ echo "<style>*{margin:0}svg{display:block;width:$2px;height:$2px}</style>$3" > "$T/$1.html"; "$C" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$(cygpath -w "$T/p$1")" --default-background-color=00000000 --window-size=$2,$2 --screenshot="$(cygpath -w "$PWD/public/$1.png")" "file:///$(cygpath -m "$T/$1.html")" 2>/dev/null; }
r icon-192 192 "$(cat public/icon.svg)" & r icon-512 512 "$(cat public/icon.svg)" &
V="<svg viewBox='0 0 26 26'><rect width='26' height='26' fill='#17181b'/><g transform='translate(13 13) scale(.86) translate(-13 -13)'>$A</g></svg>"
r icon-180 180 "$V" & r icon-mask 512 "$V" & r badge 96 "<svg viewBox='4 4 18 18'>$A</svg>" & wait
