import {
  brightness,
  D20_FACES,
  faceToFront,
  labelFaces,
  quatFromAxis,
  quatMultiply,
  quatSlerp,
  quatToMatrix,
  rotateVector,
} from './d20-geometry';

describe('W20-Geometrie', () => {
  it('besteht aus 20 Flächen mit je einer gegenüberliegenden Fläche', () => {
    expect(D20_FACES).toHaveLength(20);
    for (const face of D20_FACES) {
      const opposite = D20_FACES[face.opposite];
      expect(opposite.opposite).toBe(face.index);
      expect(face.normal[0] * opposite.normal[0] + face.normal[1] * opposite.normal[1] + face.normal[2] * opposite.normal[2]).toBeCloseTo(-1);
    }
  });

  it('beschriftet den W20 mit 1 bis 20 und gegenüberliegende Flächen ergeben 21', () => {
    const labels = labelFaces(20);
    expect([...labels].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (const face of D20_FACES) expect(labels[face.index] + labels[face.opposite]).toBe(21);
  });

  it('beschriftet kleinere Würfel mit allen Werten von 1 bis zur Seitenzahl', () => {
    for (const sides of [4, 6, 8, 10, 12]) {
      const labels = labelFaces(sides);
      expect(new Set(labels)).toEqual(new Set(Array.from({ length: sides }, (_, i) => i + 1)));
    }
  });

  it('dreht jede Fläche mit der Spitze nach oben zum Betrachter', () => {
    for (const face of D20_FACES) {
      const q = faceToFront(face);
      const normal = rotateVector(q, face.basis[2]);
      const down = rotateVector(q, face.basis[1]);
      expect(normal[0]).toBeCloseTo(0);
      expect(normal[1]).toBeCloseTo(0);
      expect(normal[2]).toBeCloseTo(1);
      expect(down[1]).toBeCloseTo(1);
    }
  });

  it('interpoliert Drehungen ohne Sprung und hält Matrizen orthogonal', () => {
    const a = quatFromAxis([0, 1, 0], 0.4);
    const b = quatMultiply(quatFromAxis([1, 0, 0], 2.2), a);
    expect(quatSlerp(a, b, 0)).toEqual(a);
    const mid = quatToMatrix(quatSlerp(a, b, 0.5));
    const dotRows = mid[0][0] * mid[1][0] + mid[0][1] * mid[1][1] + mid[0][2] * mid[1][2];
    expect(dotRows).toBeCloseTo(0);
    expect(brightness([0, 0, 1])).toBeGreaterThan(brightness([0, 0, -1]));
  });
});
