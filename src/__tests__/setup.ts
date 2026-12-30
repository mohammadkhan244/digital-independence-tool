import '@testing-library/jest-dom';

// Minimal localStorage mock for jsdom (jsdom provides one but it's not persistent across modules)
// We rely on jsdom's built-in; just ensure it resets between tests.
beforeEach(() => {
  localStorage.clear();
});
