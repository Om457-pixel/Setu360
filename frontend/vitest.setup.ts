import "@testing-library/jest-dom/vitest";
import { expect } from "vitest";
import * as axeMatchers from "vitest-axe/matchers";

// vitest-axe's own `extend-expect` entry targets Vitest 3's expect instance, so
// register its matchers directly for Vitest 4.
expect.extend(axeMatchers as unknown as Parameters<typeof expect.extend>[0]);
