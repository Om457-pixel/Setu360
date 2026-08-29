import { webcrypto } from "node:crypto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UploadPanel from "./UploadPanel";

beforeAll(() => {
  // jsdom ships a Crypto stub without subtle/randomUUID; the panel needs both.
  Object.defineProperty(globalThis, "crypto", {
    value: webcrypto,
    configurable: true,
  });
});

function csv(name = "sanitation-2025.csv") {
  return new File(["ulb,score\nmh-csmc,63.1\n"], name, { type: "text/csv" });
}

describe("UploadPanel", () => {
  it("lists the policy for every accepted category", () => {
    render(<UploadPanel />);

    expect(screen.getByText("Dataset")).toBeInTheDocument();
    expect(screen.getByText("Photo")).toBeInTheDocument();
    expect(screen.getByText("Video")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /verify and stage file/i })).toBeDisabled();
  });

  it("accepts a supported dataset and produces a receipt with a checksum", async () => {
    const user = userEvent.setup();
    render(<UploadPanel />);

    await user.upload(screen.getByLabelText(/choose a dataset/i), csv());

    const verify = screen.getByRole("button", { name: /verify and stage file/i });
    await waitFor(() => expect(verify).toBeEnabled());
    expect(screen.getByText("sanitation-2025.csv")).toBeInTheDocument();
    expect(screen.getByText("dataset")).toBeInTheDocument();

    await user.click(verify);

    await waitFor(() =>
      expect(screen.getByText(/verification receipt/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/not persisted/i)).toBeInTheDocument();
    expect(screen.getByText(/^[0-9a-f]{64}$/)).toBeInTheDocument();
  });

  it("rejects a file whose declared media type conflicts with its extension", async () => {
    const user = userEvent.setup();
    render(<UploadPanel />);

    await user.upload(
      screen.getByLabelText(/choose a dataset/i),
      new File(["ulb,score\n"], "indicators.xlsx", { type: "text/csv" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/not compatible with \.xlsx/i),
    );
    expect(screen.getByRole("button", { name: /verify and stage file/i })).toBeDisabled();
  });

  it("rejects an unsupported extension dropped onto the dropzone", async () => {
    render(<UploadPanel />);
    const dropzone = screen.getByText(/drag a file here/i).parentElement!;

    fireEvent.drop(dropzone, {
      dataTransfer: {
        files: [new File(["MZ"], "payload.exe", { type: "application/octet-stream" })],
      },
    });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/unsupported file extension/i),
    );
    expect(screen.getByRole("button", { name: /verify and stage file/i })).toBeDisabled();
  });

  it("blocks submission when the description exceeds the policy limit", async () => {
    const user = userEvent.setup();
    render(<UploadPanel />);

    await user.upload(screen.getByLabelText(/choose a dataset/i), csv());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /verify and stage file/i })).toBeEnabled(),
    );

    const description = screen.getByLabelText(/description/i);
    await user.click(description);
    await user.paste("x".repeat(501));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /verify and stage file/i })).toBeDisabled(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/500 Unicode characters or fewer/i);
  });
});
