#!/bin/sh
# Tager de fire skærme som PNG (390 × 844 pt, 3x). Kør: sh capture.sh
cd "$(dirname "$0")" && mkdir -p ud
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for s in glas-idag glas-hrv grafit-idag grafit-hrv; do
  "$CHROME" --headless=new --hide-scrollbars --force-device-scale-factor=3 --window-size=390,844 \
    --virtual-time-budget=6000 --allow-file-access-from-files --screenshot="ud/$s.png" \
    "file://$PWD/retninger.html?only=$s" 2>/dev/null
done
ls -la ud
