from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
LOG = ROOT / '.runtime-new' / 'public-tunnel.log'
if not LOG.exists():
    raise SystemExit('Tunnel log not found')
matches = re.findall(r'https://[a-z0-9-]+\.trycloudflare\.com', LOG.read_text(errors='ignore'))
if not matches:
    raise SystemExit('Public URL not ready yet')
print(matches[-1])
