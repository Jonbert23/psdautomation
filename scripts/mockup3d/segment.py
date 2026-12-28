"""Label every triangle of the welded Tripo shirt with a garment part (rules.py) and a layer (outside/inside)."""
import sys, numpy as np, scipy.sparse as sp
sys.path.insert(0, sys.argv[1]); import rules
w = sys.argv[2]
z = np.load(w + "/weld.npz"); W, T = z["W"], z["T"]
C = W[T].mean(1)
FN = np.cross(W[T[:, 1]] - W[T[:, 0]], W[T[:, 2]] - W[T[:, 0]]); FN /= np.linalg.norm(FN, axis=1, keepdims=True) + 1e-20
table = rules.zmid_table(C)
part = rules.parts(C, table)
outside = np.einsum("ij,ij->i", FN, rules.outward(C, part, table)) > 0
VF = sp.csr_matrix((np.ones(T.size), (T.ravel(), np.repeat(np.arange(len(T)), 3))), shape=(len(W), len(T)))
FF = (VF.T @ VF).tocsr(); deg = np.asarray(FF.sum(1)).ravel()
for _ in range(3):
    outside = (FF @ outside.astype(np.float32)) / deg > 0.5
np.savez(w + "/labels.npz", part=part, outside=outside, table=table)
for i, nm in enumerate(["front", "back", "left sleeve", "right sleeve", "collar"]):
    m = part == i; print(f"{nm:12s} faces {m.sum():8d}  outside {100*outside[m].mean():.1f}%")
