"""3D force layout for the Knowledge Space graph (src/content/data/notes.json -> notes_layout.json).
Fields start on a ring; a Fruchterman-Reingold pass pulls linked notes together. Output: positions in metres,
a cloud about 1.8 m wide, 0.7 m tall, rounded to mm. Run: uv run --with numpy python scripts/layout_notes.py"""
import json
from pathlib import Path
import numpy as np

D = Path(__file__).resolve().parents[1] / "src" / "content" / "data"
g = json.load(open(D / "notes.json"))
nodes, links = g["nodes"], g["links"]
fields = sorted({n["field"] for n in nodes})
rng = np.random.default_rng(7)
N = len(nodes)
fi = np.array([fields.index(n["field"]) for n in nodes])
ang = 2 * np.pi * fi / len(fields)
P = np.stack([np.cos(ang) * 1.0, rng.normal(0, 0.15, N), np.sin(ang) * 1.0], 1) + rng.normal(0, 0.25, (N, 3))
E = np.array(links, dtype=int)
k = 0.09
temp = 0.12
for it in range(260):
    disp = np.zeros_like(P)
    for s in range(0, N, 256):                       # repulsion in blocks (N^2 but small)
        d = P[s:s + 256, None, :] - P[None, :, :]
        dist2 = (d ** 2).sum(-1) + 1e-4
        disp[s:s + 256] += (d * (k * k / dist2)[..., None]).sum(1)
    d = P[E[:, 0]] - P[E[:, 1]]                      # attraction along links
    dist = np.sqrt((d ** 2).sum(-1)) + 1e-6
    f = (dist ** 2 / k)[:, None] * d / dist[:, None]
    np.add.at(disp, E[:, 0], -f)
    np.add.at(disp, E[:, 1], f)
    centre = np.stack([np.cos(ang), np.zeros(N), np.sin(ang)], 1) * 0.9   # a weak pull to each field's home
    disp += (centre - P) * 0.6
    disp[:, 1] -= P[:, 1] * 0.8                      # flatten: a cloud, not a ball
    L = np.sqrt((disp ** 2).sum(-1))[:, None] + 1e-9
    P += disp / L * np.minimum(L, temp)
    temp *= 0.985
P -= P.mean(0)
scale = 0.9 / np.percentile(np.abs(P[:, [0, 2]]), 98)
P *= scale
P[:, 1] = np.clip(P[:, 1], -0.35, 0.35)
deg = np.bincount(E.ravel(), minlength=N)
json.dump({"fields": fields, "pos": np.round(P, 3).tolist(), "field": fi.tolist(), "degree": deg.tolist()},
          open(D / "notes_layout.json", "w"), separators=(",", ":"))
print("layout", N, "nodes", len(E), "links; extent", np.round(P.min(0), 2).tolist(), np.round(P.max(0), 2).tolist())
