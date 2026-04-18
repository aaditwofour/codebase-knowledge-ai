const { cosineSimilarity } = require('../src/query/retriever');

describe('cosineSimilarity', () => {
  test('identical vectors = 1', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 5);
  });
  test('orthogonal vectors = 0', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });
  test('empty or mismatched returns 0', () => {
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
  });
});
