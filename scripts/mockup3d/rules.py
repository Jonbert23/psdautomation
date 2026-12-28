"""The garment-part rules, as functions of position, measured on this model (Tripo units, front faces +Z).
Parts: 0 front body, 1 back body, 2 left sleeve (+X, wearer's left), 3 right sleeve (-X), 4 collar."""
import numpy as np

SEAM_Y = [0.000, 0.050, 0.078, 0.095, 0.100, 0.105, 0.110, 0.120, 0.128, 0.200]
SEAM_X = [9.000, 9.000, 0.0355, 0.0360, 0.0385, 0.0405, 0.0410, 0.0415, 0.0425, 0.0425]
BIN = 0.002

def neck_base(z):
    return 0.1383 - 0.32 * z

def is_sleeve(C):
    return np.abs(C[:, 0]) > np.interp(C[:, 1], SEAM_Y, SEAM_X)

def is_collar(C, sleeve):
    return (C[:, 1] > neck_base(C[:, 2]) + 0.0004) & (np.abs(C[:, 0]) < 0.021) & ~sleeve

def zmid_table(C):
    """Middle of the torso in Z for each 2 mm slice, measured on the dense model."""
    sleeve = is_sleeve(C); torso = ~sleeve & ~is_collar(C, sleeve)
    b = np.round(C[:, 1] / BIN).astype(int)
    zmax = np.full(b.max() + 2, -1.0); zmin = np.full(b.max() + 2, 1.0)
    np.maximum.at(zmax, b[torso], C[torso, 2]); np.minimum.at(zmin, b[torso], C[torso, 2])
    return (zmax + zmin) / 2

def split_z(C, table):
    b = np.clip(np.round(C[:, 1] / BIN).astype(int), 0, len(table) - 1)
    zmid = table[b]
    # Over the shoulders the split follows the shoulder ridge, blended in between y = 0.105 and 0.125.
    ridge = np.interp(np.abs(C[:, 0]), [0.0, 0.016, 0.020, 0.032, 0.045], [-0.012, -0.010, -0.0103, -0.0067, -0.0065])
    t = np.clip((C[:, 1] - 0.105) / 0.020, 0, 1)
    return zmid * (1 - t) + ridge * t

def parts(C, table):
    sleeve = is_sleeve(C); collar = is_collar(C, sleeve)
    front = C[:, 2] >= split_z(C, table)
    return np.where(sleeve, np.where(C[:, 0] > 0, 2, 3), np.where(collar, 4, np.where(front, 0, 1))).astype(np.int8)

def outward(C, part, table):
    """Direction away from each part's centre line; a face is on the outside when its normal agrees."""
    r = np.zeros_like(C, dtype=float)
    t = part <= 1
    r[t] = C[t] - np.c_[np.zeros(t.sum()), np.minimum(C[t, 1], 0.09), split_z(C[t], table)]
    s = (part == 2) | (part == 3)
    r[s] = C[s] - np.c_[np.sign(C[s, 0]) * 0.0465, np.clip(C[s, 1], 0.085, 0.108), np.full(s.sum(), -0.004)]
    c = part == 4
    r[c] = C[c] - np.c_[np.zeros(c.sum()), C[c, 1], np.full(c.sum(), -0.002)]
    r[c, 1] = 0
    return r
