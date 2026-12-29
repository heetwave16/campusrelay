from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import re,os
os.chdir(Path(__file__).resolve().parent)
out=Path('release')
out.mkdir(exist_ok=True)
d=Path('dist')
h=(d/'index.html').read_text()
def strip_module_glue(src):
 src=re.sub(r'^import\s+(?:[\s\S]*?\s+from\s+)?[\'"][^\'"]+[\'"];?\s*$','',src,flags=re.M)
 return re.sub(r'^export\s+','',src,flags=re.M)
offline_stub='const McpClient=class{async listTools(){throw new Error("MCP requires the web app.")}};\n'
# Keep the spatial module scoped like the browser import. Its DOM helpers are private.
space='const {mountSpace,isStudy}=(()=>{'+strip_module_glue((d/'space.js').read_text())+';return {mountSpace,isStudy}})();'
code=offline_stub+space+'\n;\n'.join(strip_module_glue((d/f).read_text()) for f in ['data.js','peer-config.js','core.js','adaptive.js','notice.js','judgment.js','providers.js','intake.js','board.js','app.js'])
h=h[:h.index('<link')]+'<style>'+''.join((d/f).read_text() for f in ['styles.css','space.css','runtime/relay.css'])+'#ai-pill,#overview-ai,.relay-scout{display:none!important}'+'</style>'+h[h.index('</head>'):]
h=re.sub('<a href="agent-manifest.*?</a><a href="source.zip".*?</a>','',h)
h=h[:h.index('<section class="assistant"')]+'<section class="assistant" id="assistant"><button id="close-copilot">Close</button><div id="trace-proposal"></div><h2>Offline edition</h2><p>Use Quick answers in Ask agents for local results. Live chat, the opportunity boards and account sync require the full project.</p></section>'+h[h.index('</section>',h.index('<section class="assistant"'))+10:]
h=h.replace('Run a local check or ask your connected model below.','Run a local check on your saved notices.').replace('</body>','<script type="module">'+code+'</script></body>')
(out/'CampusRelay-Local.html').write_text(h)
roots=[Path('.')]
def sources(z,include):
 for root in roots:
  for f in sorted(root.rglob('*')):
   rel=f.relative_to(root)
   if rel.as_posix() in {'docs/.nojekyll','.codex/config.toml','.gitignore','.env.example','Start CampusRelay.command'} and f.is_file() and not f.is_symlink():
    z.write(f,root.resolve().name+'/'+rel.as_posix())
    continue
   if not f.is_file() or f.is_symlink() or any(x.startswith('.') and x!='.well-known' for x in rel.parts):continue
   if rel.parts[0] not in 'dist docs tests tools api README.md DEMO_SCRIPT.md RELEASE_REPORT.md GO_NO_GO.md VERIFICATION.md PRODUCT_AUDIT.md RECORDING.md package.json package.py server.mjs connectors.mjs create-network.mjs rebuild.sh auth.mjs vercel.json'.split():continue
   if f.name=='source.zip':continue
   z.write(f,root.resolve().name+'/'+rel.as_posix())
with ZipFile(out/'CampusRelay-Local.zip','w',ZIP_DEFLATED) as z:
 sources(z,True)
 z.write(out/'CampusRelay-Local.html','CampusRelay-Local.html')
 assert z.testzip() is None
