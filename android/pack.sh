#!/bin/bash
# Копирует собранный редактор в assets/www и подключает android-bridge.js
set -e
E=/home/claude/editor; W=/home/claude/apk/app/src/main/assets/www
rm -rf "$W"; mkdir -p "$W/ffmpeg"
cp "$E/app-assets.json" "$E/mp4-muxer.js" "$E/mp4box.js" "$E/nanotrack-models.json" "$E/ort-wasm-glue.js" "$E/ort-wasm-simd-threaded.wasm" "$E/ort.wasm.min.js" "$E/text-animation.js" "$W/"
cp "$E"/ffmpeg/* "$W/ffmpeg/"
cp /home/claude/apk/web/android-bridge.js "$W/"
python3 -I - "$E/index.html" "$W/index.html" <<'PY'
import sys
s=open(sys.argv[1]).read();k='<script src="mp4-muxer.js"></script>';assert s.count(k)==1
s=s.replace(k,'<script src="android-bridge.js"></script>\n'+k,1);open(sys.argv[2],'w').write(s)
PY
du -sh "$W"
