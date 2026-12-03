import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { CaptureBar } from "./capture-bar";

describe("CaptureBar", () => {
  it("explains what's wrong with an invalid link", async () => {
    const user = userEvent.setup();
    render(<CaptureBar />);

    const input = screen.getByRole("textbox", { name: "Link to save" });
    await user.type(input, "ftp://files.example.com/a.pdf");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Only http and https links can be saved.");
  });

  it("acknowledges a valid link without pretending to store it", async () => {
    const user = userEvent.setup();
    render(<CaptureBar />);

    await user.type(
      screen.getByRole("textbox", { name: "Link to save" }),
      "arxiv.org/abs/1706.03762{Enter}",
    );

    expect(screen.getByRole("status")).toHaveTextContent(/arxiv\.org looks good/);
    expect(screen.getByRole("status")).toHaveTextContent(/nothing was stored/);
  });

  it("clears the message as soon as the link is edited", async () => {
    const user = userEvent.setup();
    render(<CaptureBar />);

    const input = screen.getByRole("textbox", { name: "Link to save" });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("status")).toHaveTextContent("Paste a link to save it.");

    await user.type(input, "h");
    expect(screen.queryByRole("status")).toBeNull();
    expect(input).not.toHaveAttribute("aria-invalid");
  });
});
