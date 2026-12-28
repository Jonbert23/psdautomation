"""Weld the Tripo mesh by position (Tripo splits vertices at every UV island) -> work/weld.npz."""
import sys, numpy as np
w = sys.argv[1]
d = np.load(w + "/raw.npz"); P, I = d["P"], d["I"]
key = np.round(P / 1e-6).astype(np.int64)
_, wid, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
inv = inv.ravel()
np.savez(w + "/weld.npz", W=P[wid], T=inv[I], inv=inv)
print("welded", len(wid), "of", len(P), "vertices")
