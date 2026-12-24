"""Run the actual candidate API against a disposable restored clone only.

No ports are published. Synthetic identities/sessions never touch production.
All inspected environment/secret-path metadata stays in root-only evidence.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import uuid

clone, image, evidence_arg, name = sys.argv[1:]
if os.geteuid() != 0 or not re.fullmatch(r"hg_dice_clone_[a-z0-9_]+", clone):
    raise SystemExit("Candidate QA requires root and a disposable clone")
if not re.fullmatch(r"hg-custom-dice-[a-z0-9-]+-qa", name):
    raise SystemExit("Unexpected candidate container name")
root = Path(__file__).resolve().parent
evidence = Path(evidence_arg)
if not evidence.is_dir():
    raise SystemExit("Missing evidence directory")


def run(args, **kwargs):
    return subprocess.run(args, check=True, text=True, capture_output=True, **kwargs)


def query(sql):
    return run(["docker", "exec", "-i", "hollowgate-postgres-1", "psql", "-XqAt",
                "-U", "hollowgate", "-d", clone, "-v", "ON_ERROR_STOP=1"], input=sql).stdout.strip()


if query("SELECT current_database();") != clone:
    raise SystemExit("Clone identity mismatch")
original = json.loads(run(["docker", "inspect", "hollowgate-production-private-aruba-api-1"]).stdout)[0]
postgres = json.loads(run(["docker", "inspect", "hollowgate-postgres-1"]).stdout)[0]
networks = set(original["NetworkSettings"]["Networks"]) & set(postgres["NetworkSettings"]["Networks"])
if len(networks) != 1:
    raise SystemExit("Ambiguous database network; refusing to guess")
user = original["Config"].get("User", "")
if user in ("", "root", "0", "0:0"):
    raise SystemExit("Original API must use its restricted OS identity")
env = dict(item.split("=", 1) for item in original["Config"]["Env"])
env.update(PGDATABASE=clone, AUTH_VTT_DICE_LIBRARY_CORE_ENABLED="true",
           AUTH_VTT_DICE_FACE_IMAGES_ENABLED="true")
if any("\n" in value or "\r" in value for value in env.values()):
    raise SystemExit("Multiline environment cannot be copied safely")
env_file = evidence / "candidate-clone.env"
env_file.write_text("".join(f"{key}={value}\n" for key, value in sorted(env.items())), encoding="utf8")
env_file.chmod(0o600)
args = ["docker", "run", "-d", "--name", name, "--network", networks.pop(),
        "--user", user, "--workdir", "/app", "--read-only", "--cap-drop=ALL",
        "--security-opt=no-new-privileges:true", "--tmpfs", "/tmp:rw,noexec,nosuid,size=16m",
        "--env-file", str(env_file)]
for mount in original["Mounts"]:
    if mount["Type"] != "bind" or not mount["Destination"].startswith("/run/secrets/"):
        raise SystemExit("Unexpected original mount; refusing to expose it to candidate")
    if "," in mount["Source"] or "," in mount["Destination"]:
        raise SystemExit("Unsafe mount path")
    args += ["--mount", f'type=bind,src={mount["Source"]},dst={mount["Destination"]},readonly']
actors = {}
for key in ("gm", "player", "other"):
    token = secrets.token_urlsafe(32)
    actors[key] = dict(id=str(uuid.uuid4()), token=token)
campaign = str(uuid.uuid4())
state = dict(campaign=campaign, **actors)
statements = ["BEGIN;"]
for key, actor in actors.items():
    statements.append(
        "INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source)"
        f" VALUES('{actor['id']}','qa-native-{actor['id']}@example.invalid','Native {key}','active',now(),'local');")
    digest = hashlib.sha256(actor["token"].encode("ascii")).hexdigest()
    statements.append(
        "INSERT INTO hollowgate_auth.sessions(user_id,token_hash,expires_at)"
        f" VALUES('{actor['id']}',decode('{digest}','hex'),now()+interval '15 minutes');")
gm = actors["gm"]["id"]
statements.append(f"INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES('{campaign}','{gm}','Native API QA','hsc');")
for key in ("player", "other"):
    statements.append(f"SELECT hollowgate_vtt.set_campaign_membership('{gm}','{campaign}','{actors[key]['id']}','player',true);")
statements.append("COMMIT;")
created = False
try:
    # Refuse reuse: never remove or replace an unfamiliar container.
    if subprocess.run(["docker", "container", "inspect", name], capture_output=True).returncode == 0:
        raise RuntimeError("Candidate QA container already exists")
    run(args + [image])
    created = True
    port = int(env.get("PORT", "3000"))
    health = f"""
    let ok=false;
    for(let attempt=0;attempt<30;attempt++){{
      try{{const r=await fetch('http://127.0.0.1:{port}/ready');
        if(r.ok&&(await r.json()).database==='ready'){{ok=true;break;}}}}catch{{}}
      await new Promise(resolve=>setTimeout(resolve,1000));
    }}
    if(!ok)throw Error('Isolated candidate did not become ready');
    """
    run(["docker", "exec", name, "node", "--input-type=module", "-e", health], timeout=45)
    query("\n".join(statements))
    result = run(["docker", "exec", "-i", "-e", "HG_DICE_QA_STATE=" + json.dumps(state),
                  name, "node", "--input-type=module"],
                 input=(root / "custom-dice-api-smoke.mjs").read_text(encoding="utf8"), timeout=90)
    (evidence / "candidate-api-qa.log").write_text(result.stdout, encoding="utf8")
    if "CUSTOM_DICE_CANDIDATE_API_QA_OK" not in result.stdout:
        raise RuntimeError("Candidate API did not confirm QA")
    # Remove only our generated campaign/user IDs, exclusively from the clone.
    ids = ",".join(f"'{actor['id']}'" for actor in actors.values())
    query(f"""
    BEGIN;
    DELETE FROM hollowgate_vtt.campaign_chat_messages WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.campaign_notes WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.dice_face_leases WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.dice_face_links WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.custom_dice WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.dice_formulas WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.dice_library_folders WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.dice_face_blobs WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.campaign_members WHERE campaign_id='{campaign}';
    DELETE FROM hollowgate_vtt.campaigns WHERE id='{campaign}';
    DELETE FROM hollowgate_auth.users WHERE id IN({ids});
    COMMIT;
    """)
    print("CUSTOM_DICE_CANDIDATE_API_QA_OK")
except subprocess.CalledProcessError as error:
    (evidence / "candidate-failure.log").write_text((error.stdout or "") + (error.stderr or ""), encoding="utf8")
    raise SystemExit("Candidate API QA failed; inspect root-only candidate-failure.log")
finally:
    if created:
        logs = subprocess.run(["docker", "logs", "--tail", "80", name], capture_output=True, text=True)
        (evidence / "candidate-container.log").write_text(logs.stdout + logs.stderr, encoding="utf8")
        run(["docker", "rm", "-f", name])
