import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/test/render";

import { Sidebar } from "./sidebar";

const navigation = vi.hoisted(() => ({ pathname: "/library" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

describe("Sidebar", () => {
  beforeEach(() => {
    navigation.pathname = "/library";
  });

  it("links to every core route", () => {
    renderWithProviders(<Sidebar />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link")).toHaveLength(12);
  });

  it("marks only the current route as the current page", () => {
    renderWithProviders(<Sidebar />);
    expect(screen.getByRole("link", { name: "Library" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  it("keeps a parent route highlighted on nested pages", () => {
    navigation.pathname = "/collections/ai-llms";
    renderWithProviders(<Sidebar />);
    expect(screen.getByRole("link", { name: "Collections" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("labels Ask Stash as coming soon", () => {
    renderWithProviders(<Sidebar />);
    expect(screen.getByRole("link", { name: /ask stash/i })).toHaveTextContent("Coming soon");
  });
});
