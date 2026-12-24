"""Assemble and checksum the isolated Session candidate bundle.

The bundle is self-contained: candidate API source (no local secrets or
tests), the verified VTT build, the static auth preview plus the public paper
assets it references, the reviewed SQL plan, the candidate Caddyfile, Compose
files and the fail-closed deployment scripts.

Usage: python package.py [--output PARENT_DIR]
"""
import hashlib
import importlib.util
import os
import shutil
import sys
import tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
NAME = 'hollowgate-session-candidate'
DEFAULT_OUTPUT = HERE / 'build'
VTT = REPO / 'deploy' / 'aruba' / 'dist' / 'vtt-pilot'
VTT_INDEX_SHA256 = '13be75a4ae60452850067dc03bd286319f6e18c552235fff2c7cad291109fd6e'
AUTH_WEB = REPO / 'apps' / 'aruba-auth-web'
API = REPO / 'apps' / 'aruba-api'
FORBIDDEN_NAMES = {'.env', 'hmac.key', 'password.txt', 'resend.key'}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def copy_file(source: Path, destination: Path, mode: int | None = None) -> None:
    if source.is_symlink() or not source.is_file():
        raise SystemExit(f'Not a regular file: {source}')
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, destination)
    if mode is not None:
        os.chmod(destination, mode)


def copy_tree(source: Path, destination: Path, skip=lambda path: False) -> int:
    count = 0
    for path in sorted(source.rglob('*')):
        if path.is_dir():
            continue
        if path.is_symlink():
            raise SystemExit(f'Refusing symlink in bundle input: {path}')
        relative = path.relative_to(source)
        if skip(relative):
            continue
        copy_file(path, destination / relative)
        count += 1
    return count


def main() -> None:
    output_parent = DEFAULT_OUTPUT
    if len(sys.argv) == 3 and sys.argv[1] == '--output':
        output_parent = Path(sys.argv[2]).resolve()
    elif len(sys.argv) != 1:
        raise SystemExit('Usage: package.py [--output PARENT_DIR]')
    bundle = output_parent / NAME
    if bundle.exists():
        if bundle.parent != output_parent or bundle.name != NAME:
            raise SystemExit('Refusing unexpected output path')
        shutil.rmtree(bundle)
    bundle.mkdir(parents=True)

    # Candidate API: only what the image needs, never local secrets/tests.
    api_out = bundle / 'api'
    for name in ('Dockerfile', 'package.json', 'package-lock.json'):
        copy_file(API / name, api_out / name)
    api_files = copy_tree(API / 'src', api_out / 'src')

    # Verified VTT build, excluding stale editor backups.
    if sha256(VTT / 'index.html') != VTT_INDEX_SHA256:
        raise SystemExit('VTT index.html is not the verified Session build')
    vtt_out = bundle / 'vtt'
    vtt_files = copy_tree(VTT, vtt_out, skip=lambda p: p.name.endswith(('.old', '~')))

    # Static auth preview and the public paper assets it references.
    auth_out = bundle / 'auth-web'
    for name in ('index.html', 'index.trial.html', 'app.mjs', 'flow.mjs',
                 'styles.css', 'paper-cards.css', 'paper-decorations.mjs'):
        copy_file(AUTH_WEB / name, auth_out / name)
    auth_files = copy_tree(AUTH_WEB / 'assets', auth_out / 'assets')

    aliases = {
        'hg-paper171-decorations.mjs': AUTH_WEB / 'paper-decorations.mjs',
        'hg-paper141-cards.css': AUTH_WEB / 'paper-cards.css',
    }
    for name, source in aliases.items():
        copy_file(source, vtt_out / 'assets' / name)
    for name in ('blood-monster-01.png', 'blood-monster-02.png', 'blood-monster-03.png',
                 'ink-01.png', 'ink-02.png', 'coffee-ring.png', 'paperclip.png',
                 'fingerprint.png', 'paper-torn.png', 'vintage-interior.jpg',
                 'vintage-abandoned-house.jpg', 'vintage-phantom.jpg'):
        copy_file(AUTH_WEB / 'assets' / 'paper-139' / name,
                  vtt_out / 'assets' / f'hg-paper139-{name}')
    for name in ('title-main-gold-138.png', 'title-sub-gold-138.png'):
        copy_file(REPO / 'deploy' / 'aruba' / 'production' / 'title-media-138' / name,
                  vtt_out / 'assets' / name)

    # Reviewed SQL plan plus its read-only verification.
    sql_out = bundle / 'sql'
    sql_out.mkdir()
    spec = importlib.util.spec_from_file_location('session_build_plan', HERE / 'build-plan.py')
    plan_module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(plan_module)
    plan = plan_module.build(REPO / 'deploy' / 'aruba' / 'sql')
    (sql_out / 'session-candidate-plan.sql').write_text(plan, encoding='utf-8', newline='\n')
    for name in ('verify-schema.sql', 'expected-schema.txt'):
        copy_file(HERE / 'sql' / name, sql_out / name)

    copy_file(HERE / 'Caddyfile.candidate', bundle / 'Caddyfile')
    copy_file(HERE / 'candidate-flags.env', bundle / 'candidate-flags.env')
    for name in ('compose.candidate.yaml', 'compose.turn.yaml'):
        copy_file(HERE / name, bundle / name)
    scripts = 0
    for script in sorted((HERE / 'scripts').glob('*.sh')):
        copy_file(script, bundle / 'scripts' / script.name, mode=0o755)
        scripts += 1
    copy_file(HERE / 'README.md', bundle / 'README.md')

    # Fail closed on anything that must never leave the developer machine.
    for path in bundle.rglob('*'):
        if not path.is_file():
            continue
        relative = path.relative_to(bundle)
        if path.name in FORBIDDEN_NAMES:
            raise SystemExit(f'Forbidden file in bundle: {relative}')
        if path.name.endswith(('.old', '~')):
            raise SystemExit(f'Stale file in bundle: {relative}')
        if relative.parts[0] == 'api' and relative.parts[1:2] == ('test',):
            raise SystemExit(f'API tests in bundle: {relative}')

    files = sorted(path for path in bundle.rglob('*') if path.is_file())
    manifest = ''.join(
        f'{sha256(path)}  {path.relative_to(bundle).as_posix()}\n' for path in files)
    (bundle / 'SHA256SUMS').write_text(manifest, encoding='utf-8', newline='\n')

    def normalize(info: tarfile.TarInfo) -> tarfile.TarInfo:
        # Windows has no executable bit: set deterministic Unix modes so the
        # extracted scripts stay executable on the VPS.
        info.uid = info.gid = 0
        info.uname = info.gname = 'root'
        if info.isdir():
            info.mode = 0o755
        elif info.name.endswith('.sh'):
            info.mode = 0o755
        else:
            info.mode = 0o644
        return info

    archive = output_parent / f'{NAME}.tar.gz'
    with tarfile.open(archive, 'w:gz') as tar:
        tar.add(bundle, arcname=NAME, filter=normalize)

    total = sum(path.stat().st_size for path in files)
    print(f'SESSION_CANDIDATE_BUNDLE_OK files={len(files) + 1} '
          f'api_src={api_files} vtt={vtt_files} auth_web={auth_files} scripts={scripts} '
          f'bytes={total} bundle={bundle} archive={archive} '
          f'archive_sha256={sha256(archive)}')


if __name__ == '__main__':
    main()
