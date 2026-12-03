import { render, type RenderOptions } from "@testing-library/react";
import type * as React from "react";

import { Providers } from "@/components/providers";
import { CommandMenuProvider } from "@/components/shell/command-menu-context";

/** Render with the same providers the app shell uses. */
export function renderWithProviders(ui: React.ReactElement, options?: RenderOptions) {
  return render(ui, {
    wrapper: ({ children }) => (
      <Providers>
        <CommandMenuProvider>{children}</CommandMenuProvider>
      </Providers>
    ),
    ...options,
  });
}
