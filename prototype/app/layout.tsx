import type { ReactNode } from "react";
import "./globals.css";
export const metadata = { title: "stash. — Stay curious", description: "A little library for everything worth revisiting." };
export default function Layout({children}:{children:ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
