"""Verify packaging boundaries and print a stable digest of the two sites."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
import os

root = Path(__file__).resolve().parents[1]
os.chdir(root)
secrets = set()
if Path('.env').exists():
    for line in Path('.env').read_text().splitlines():
        key, _, raw = line.partition('=')
        value = raw.strip().strip("'\"")
        if key.strip().endswith(('_KEY', '_TOKEN', '_SECRET')) and len(value) >= 8:
            secrets.add(value.encode())


def check(name, data):
    parts = Path(name).parts
    if (name.startswith('/') or '..' in parts or
            any(part in {'.git', '.codex', 'node_modules', '.vercel'} or
                (part.startswith('.env') and part != '.env.example') for part in parts)):
        raise SystemExit('Unexpected private path in release')
    if any(secret in data for secret in secrets):
        raise SystemExit('Configured credential found in release')


digest = sha256()
files = sorted(f for site in ('dist', 'docs') for f in Path(site).rglob('*') if f.is_file())
html = Path('release/CampusRelay-Local.html')
with ZipFile('release/CampusRelay-Local.zip') as archive:
    if archive.testzip() is not None:
        raise SystemExit('Archive integrity check failed')
    for name in archive.namelist():
        check(name, archive.read(name))
    if archive.read(html.name) != html.read_bytes():
        raise SystemExit('Offline page differs from archive')
    for f in files:
        data = f.read_bytes()
        check(str(f), data)
        if archive.read(root.name + '/' + f.as_posix()) != data:
            raise SystemExit('Published file differs from archive')
        digest.update(f.as_posix().encode() + b'\0' + sha256(data).digest())
    print(len(archive.namelist()), 'archive members checked')
print(len(files), 'published files checked. Site pair SHA-256', digest.hexdigest())
