// Registers Vitest globals (describe/it/expect) and custom matcher types so
// `tsc --noEmit` and `next build` can typecheck test files.
/// <reference types="vitest/globals" />

import "@testing-library/jest-dom/vitest";

// vitest-axe ships its augmentation against the legacy `Vi` namespace, which
// Vitest 4 no longer reads, so declare the matcher against the current module.
declare module "vitest" {
  interface Assertion {
    toHaveNoViolations(): void;
  }
  interface AsymmetricMatchersContaining {
    toHaveNoViolations(): void;
  }
}
