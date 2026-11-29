import argparse
from pathlib import Path
import re
import zipfile


ROOT = Path(__file__).resolve().parents[1]
ASSETS = [
    'dashboard.css',
    'dashboard.js',
    'katup-favicon.png',
    'katup-logo.webp',
    'operator-theme.css',
    'traffic-bottleneck.jpg',
]


def detect_tunnel_url():
    log = ROOT / '.runtime-new' / 'public-tunnel.log'
    if not log.exists():
        raise SystemExit('Tunnel log not found, pass --api-base explicitly')
    matches = re.findall(r'https://[a-z0-9-]+\.trycloudflare\.com', log.read_text(errors='ignore'))
    if not matches:
        raise SystemExit('Tunnel URL not found, pass --api-base explicitly')
    return matches[-1]


def main():
    parser = argparse.ArgumentParser(description='Build Cloudflare Pages zip bundle for KATUP presentation demo')
    parser.add_argument('--api-base', default='', help='Backend HTTPS URL (defaults to active katup-new-tunnel URL)')
    parser.add_argument('--output', default=str(ROOT / 'katup-pages-demo-en.zip'), help='Output zip path')
    args = parser.parse_args()
    api_base = (args.api_base or detect_tunnel_url()).rstrip('/')
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(ROOT / 'deploy/index.html', 'index.html')
        for name in ASSETS:
            zf.write(ROOT / 'deploy/assets' / name, f'assets/{name}')
        zf.writestr('assets/runtime-config.js', f'window.KATUP_CONFIG = Object.freeze({{apiBase: "{api_base}"}});\n')
    print(f'Built {out} -> apiBase={api_base}')


if __name__ == '__main__':
    main()
