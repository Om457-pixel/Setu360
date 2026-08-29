import { axe } from "vitest-axe";

it("configures jsdom and accessibility matchers", async () => {
  document.body.innerHTML = '<main aria-label="Upload test setup">Ready</main>';

  expect(document.querySelector("main")).toBeInTheDocument();
  expect(await axe(document.body)).toHaveNoViolations();
});
