import json, os, time, urllib.parse, urllib.request
from datetime import datetime, timezone

def post(url, data):
    req = urllib.request.Request(url, urllib.parse.urlencode(data).encode())
    return json.load(urllib.request.urlopen(req))

def get(url, token):
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + token})
    return json.load(urllib.request.urlopen(req))

import subprocess
SEC = os.environ["STRAVA_CLIENT_SECRET"]
ENV = dict(os.environ, KEY=SEC)
def crypt(data, dec=False):
    cmd = ["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-a", "-pass", "env:KEY"] + (["-d"] if dec else [])
    return subprocess.run(cmd, input=data.encode(), capture_output=True, env=ENV, check=True).stdout.decode().strip()

code = os.environ.get("CODE", "").strip()
if code:
    r = post("https://www.strava.com/oauth/token", {"client_id": os.environ["STRAVA_CLIENT_ID"], "client_secret": SEC, "code": code, "grant_type": "authorization_code"})
else:
    r = post("https://www.strava.com/oauth/token", {"client_id": os.environ["STRAVA_CLIENT_ID"], "client_secret": SEC, "grant_type": "refresh_token", "refresh_token": crypt(open("strava-token.enc").read(), True)})
tok = r["access_token"]
open("strava-token.enc", "w").write(crypt(r["refresh_token"]) + "\n")

after = int(time.time()) - 60 * 86400
acts, page = [], 1
while True:
    batch = get(f"https://www.strava.com/api/v3/athlete/activities?after={after}&per_page=100&page={page}", tok)
    if not batch: break
    acts += batch; page += 1

out = []
for a in acts:
    km = a.get("distance", 0) / 1000
    t = a.get("moving_time", 0)
    out.append({
        "id": a["id"],
        "date": a["start_date_local"][:10],
        "type": a.get("sport_type") or a.get("type"),
        "name": a.get("name", ""),
        "km": round(km, 2),
        "time": t,
        "pace": round(t / km) if km > 0.3 else 0,
        "hr": a.get("average_heartrate", 0),
    })
out.sort(key=lambda x: x["date"])
json.dump({"updated": datetime.now(timezone.utc).isoformat(timespec="minutes"), "activities": out},
          open("strava.json", "w"), ensure_ascii=False, indent=1)
print(len(out), "activités")
