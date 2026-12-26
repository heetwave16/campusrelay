from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import re,os
os.chdir(Path(__file__).resolve().parent)
out=Path('release')
out.mkdir(exist_ok=True)
d=Path('dist')
h=(d/'index.html').read_text()
code='\n;\n'.join(re.sub(r'^import .*?$|^export ','',(d/f).read_text(),flags=re.M) for f in ['data.js','core.js','board.js','app.js'])
h=h[:h.index('<link')]+'<style>'+(d/'styles.css').read_text()+'</style>'+h[h.index('</head>'):]
h=re.sub('<a href="agent-manifest.*?</a><a href="source.zip".*?</a>','',h)
h=h[:h.index('<section class="assistant"')]+'<section class="assistant" id="assistant"><h2>Offline edition</h2><p>Use Quick answers in Ask agents for local results. Live chat, the independent board and account sync require the full project.</p></section>'+h[h.index('</section>')+10:]
h=h.replace('Run a local check or ask your connected model below.','Run a local check on your saved notices.').replace('</body>','<script type="module">'+code+'</script></body>')
(out/'CampusRelay-Local.html').write_text(h)
roots=[Path('.')]
peer_root=Path('../campusrelay-peer')
if (peer_root/'dist').is_dir():
 roots.append(peer_root)
def sources(z,include):
 for root in roots:
  for f in sorted(root.rglob('*')):
   rel=f.relative_to(root)
   if rel.as_posix() in {'.codex/config.toml','.gitignore','.env.example','Start CampusRelay.command'} and f.is_file() and not f.is_symlink():
    z.write(f,root.resolve().name+'/'+rel.as_posix())
    continue
   if not f.is_file() or f.is_symlink() or any(x.startswith('.') and x!='.well-known' for x in rel.parts):continue
   if rel.parts[0] not in 'dist tests tools README.md RECORDING.md package.json package.py server.mjs connectors.mjs create-network.mjs rebuild.sh auth.mjs'.split():continue
   if f.name=='source.zip' and not include:continue
   z.write(f,root.resolve().name+'/'+rel.as_posix())
for root in roots:
 with ZipFile(root/'dist/source.zip','w',ZIP_DEFLATED) as z:sources(z,False)
with ZipFile(out/'CampusRelay-Local.zip','w',ZIP_DEFLATED) as z:
 sources(z,True)
 z.write(out/'CampusRelay-Local.html','CampusRelay-Local.html')
 assert z.testzip() is None
