# Tek dosyalık demo üretir: docs/index.html + demo.json + sesler + logolar + yazı tipleri tek HTML içinde.
# Kullanım: python3 test/tekdosya.py cikti.html
import base64, json, re, sys, glob, os
s = open('docs/index.html', encoding='utf8').read(); d = open('docs/demo.json', encoding='utf8').read()
a = "import CFG from './firebase-config.js';"; b = "const d = await (await fetch('demo.json?' + Date.now())).json();"
assert a in s and b in s
uri = lambda f, mime: 'data:' + mime + ';base64,' + base64.b64encode(open(f, 'rb').read()).decode()
ses = {k: uri(f'docs/ses/{k}.mp3', 'audio/mpeg') for k in ('cay', 'zar')}
lg = {os.path.basename(f)[:-4]: uri(f, 'image/png') for f in sorted(glob.glob('docs/logo/*.png'))}
s = s.replace(a, "const CFG = null; window.SES_VERI = " + json.dumps(ses) + "; window.LOGO_VERI = " + json.dumps(lg) + ";").replace(b, "const d = " + d.replace('</', '<\\/') + ";")
s = re.sub(r"url\(font/([a-z0-9]+\.woff2)\)", lambda m: 'url(' + uri('docs/font/' + m.group(1), 'font/woff2') + ')', s)
for l in ('<link rel="manifest" href="manifest.webmanifest">\n', '<link rel="icon" href="icon-192.png">\n', '<link rel="apple-touch-icon" href="icon-192.png">\n'): s = s.replace(l, '')
open(sys.argv[1], 'w', encoding='utf8').write(s); print(sys.argv[1], len(s))
