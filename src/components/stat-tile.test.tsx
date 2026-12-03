import { render, screen } from "@testing-library/react";
import { Bookmark } from "lucide-react";
import { describe, expect, it } from "vitest";

import { StatGrid, StatTile } from "./stat-tile";

describe("StatTile", () => {
  it("pairs the label and a formatted, tabular value in a description list", () => {
    render(
      <StatGrid>
        <StatTile label="Saved" value={1284} icon={Bookmark} tone="lilac" />
      </StatGrid>,
    );

    const term = screen.getByRole("term");
    const value = screen.getByRole("definition");
    expect(term).toHaveTextContent("Saved");
    expect(value).toHaveTextContent("1,284");
    expect(value).toHaveClass("tabular-nums");
    expect(term.closest("dl")).not.toBeNull();
  });
});
