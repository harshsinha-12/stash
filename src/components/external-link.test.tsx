import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ExternalLink } from "./external-link";

describe("ExternalLink", () => {
  it("opens in a new tab without exposing the opener or referrer", () => {
    render(<ExternalLink href="https://example.com/article">Read it</ExternalLink>);

    const link = screen.getByRole("link", { name: /read it/i });
    expect(link).toHaveAttribute("href", "https://example.com/article");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAccessibleName("Read it, opens in a new tab");
  });
});
