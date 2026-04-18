const { classifyIntent } = require('../src/query/nlParser');

describe('classifyIntent', () => {
  test('FIND_ENTITY for "where is ..."', () => {
    expect(classifyIntent('Where is processPayment defined?').intent).toBe('FIND_ENTITY');
  });
  test('EXPLAIN_FLOW for "how does ..."', () => {
    expect(classifyIntent('How does the auth flow work?').intent).toBe('EXPLAIN_FLOW');
  });
  test('LIST_CALLERS for "who uses ..."', () => {
    expect(classifyIntent('Who uses chargeCard?').intent).toBe('LIST_CALLERS');
  });
  test('SUMMARIZE_MODULE for "what does ..."', () => {
    expect(classifyIntent('What does the payments module do?').intent).toBe('SUMMARIZE_MODULE');
  });
  test('extracts camelCase identifiers', () => {
    expect(classifyIntent('Find processPayment').entities).toContain('processPayment');
  });
});
