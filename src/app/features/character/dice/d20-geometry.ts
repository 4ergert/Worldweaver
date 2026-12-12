export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

const PHI = (1 + Math.sqrt(5)) / 2;
// Umkugelradius des Würfels als Anteil seiner Breite
const RADIUS = 0.48;
const SCALE = RADIUS / Math.hypot(1, PHI);

export const FACE_EDGE = 2 * SCALE;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => scale(a, 1 / length(a));
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function quatFromAxis(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return [Math.cos(angle / 2), axis[0] * s, axis[1] * s, axis[2] * s];
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
}

const quatNormalize = (q: Quat): Quat => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};

export function quatSlerp(a: Quat, b: Quat, t: number): Quat {
  let end = b;
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) {
    end = [-b[0], -b[1], -b[2], -b[3]];
    d = -d;
  }
  if (d > 0.9995) {
    return quatNormalize([
      a[0] + t * (end[0] - a[0]),
      a[1] + t * (end[1] - a[1]),
      a[2] + t * (end[2] - a[2]),
      a[3] + t * (end[3] - a[3]),
    ]);
  }
  const theta = Math.acos(d);
  const sin = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sin;
  const wb = Math.sin(t * theta) / sin;
  return [
    a[0] * wa + end[0] * wb,
    a[1] * wa + end[1] * wb,
    a[2] * wa + end[2] * wb,
    a[3] * wa + end[3] * wb,
  ];
}

export type Mat3 = [Vec3, Vec3, Vec3];

export function quatToMatrix([w, x, y, z]: Quat): Mat3 {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}

export function matrixToQuat(m: Mat3): Quat {
  const trace = m[0][0] + m[1][1] + m[2][2];
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return quatNormalize([s / 4, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s]);
  }
  if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2;
    return quatNormalize([(m[2][1] - m[1][2]) / s, s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s]);
  }
  if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2;
    return quatNormalize([(m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s]);
  }
  const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2;
  return quatNormalize([(m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4]);
}

export function randomAxis(random: () => number = Math.random): Vec3 {
  for (;;) {
    const v: Vec3 = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1];
    const l = length(v);
    if (l > 0.3 && l <= 1) return scale(v, 1 / l);
  }
}

export interface D20Face {
  index: number;
  normal: Vec3;
  // Orientierung der Fläche: u nach rechts, v von der Spitze zur Basis, n nach außen
  basis: Mat3;
  opposite: number;
  transform: string;
  texturePosition: string;
}

const VERTICES: Vec3[] = [
  [0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0],
  [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1],
];

const round = (n: number): number => Math.round(n * 1e5) / 1e5;

function buildFaces(): D20Face[] {
  const faces: D20Face[] = [];
  const adjacent = (p: number, q: number) => Math.abs(length(sub(VERTICES[p], VERTICES[q])) - 2) < 1e-6;
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++)
      for (let k = j + 1; k < 12; k++) {
        if (!adjacent(i, j) || !adjacent(j, k) || !adjacent(i, k)) continue;
        const apex = scale(VERTICES[i], SCALE);
        let left = scale(VERTICES[j], SCALE);
        let right = scale(VERTICES[k], SCALE);
        const center = scale(add(add(apex, left), right), 1 / 3);
        const axes = (): Mat3 => {
          const u = normalize(sub(right, left));
          const v = normalize(sub(scale(add(left, right), 0.5), apex));
          const n = cross(u, v);
          return [u, v, n];
        };
        let [u, v, n] = axes();
        if (dot(n, center) < 0) {
          [left, right] = [right, left];
          [u, v, n] = axes();
        }
        const index = faces.length;
        const c = center.map(round);
        faces.push({
          index,
          normal: normalize(center),
          basis: [u, v, n],
          opposite: -1,
          transform:
            `translate3d(calc(var(--s) * ${c[0]}), calc(var(--s) * ${c[1]}), calc(var(--s) * ${c[2]})) ` +
            `matrix3d(${[...u, 0, ...v, 0, ...n, 0, 0, 0, 0, 1].map(round).join(',')})`,
          texturePosition: `${(index * 37) % 100}% ${(index * 61) % 100}%`,
        });
      }
  for (const face of faces)
    face.opposite = faces.findIndex((other) => dot(other.normal, face.normal) < -0.99);
  return faces;
}

export const D20_FACES: readonly D20Face[] = buildFaces();

/** Beschriftung der 20 Flächen für einen Würfel mit der angegebenen Seitenzahl. */
export function labelFaces(sides: number, random: () => number = Math.random): number[] {
  const labels = new Array<number>(D20_FACES.length).fill(0);
  const order = D20_FACES.map((_, index) => index).sort(() => random() - 0.5);
  if (sides === 20) {
    // Wie beim echten W20 ergeben gegenüberliegende Flächen zusammen 21
    const numbers = Array.from({ length: 10 }, (_, i) => i + 1).sort(() => random() - 0.5);
    const done = new Set<number>();
    let next = 0;
    for (const index of order) {
      if (done.has(index)) continue;
      const opposite = D20_FACES[index].opposite;
      done.add(index);
      done.add(opposite);
      labels[index] = numbers[next];
      labels[opposite] = 21 - numbers[next++];
    }
  } else {
    order.forEach((index, position) => (labels[index] = (position % sides) + 1));
  }
  return labels;
}

/** Orientierung, bei der die Fläche mit der Spitze nach oben zum Betrachter zeigt. */
export function faceToFront(face: D20Face): Quat {
  const [u, v, n] = face.basis;
  return matrixToQuat([
    [u[0], u[1], u[2]],
    [v[0], v[1], v[2]],
    [n[0], n[1], n[2]],
  ]);
}

export function rotateVector(q: Quat, v: Vec3): Vec3 {
  const m = quatToMatrix(q);
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

const LIGHT: Vec3 = normalize([-0.45, -0.65, 0.62]);

export function brightness(normal: Vec3): number {
  return Math.max(0, dot(normal, LIGHT));
}
