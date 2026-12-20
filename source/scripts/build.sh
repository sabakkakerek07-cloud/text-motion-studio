cd /home/claude/editor && python3 -I - <<'PY'
js="{\nlet scheduleSave=null;\n"+open('part_a0.js').read()+open('part_proxy.js').read()+open('part_conv.js').read()+open('part_core.js').read()+"\n"+open('part_anim.js').read()+"\n"+open('part_gl.js').read()+"\n"+open('part_shape.js').read()+open('part_txm.js').read()+"\n"+open('part_ui.js').read()+"\n"+open('part_sheets.js').read()+"\n"+open('part_track.js').read()+"\n"+open('part_tail.js').read()+"\n}\n"
s=open('head_v5.html').read()+'<script>\n'+js+'</script>\n</body>\n</html>\n';open('index.html','w').write(s);open('/tmp/check.js','w').write(js)
PY
node --check /tmp/check.js && echo SYNTAX_OK
