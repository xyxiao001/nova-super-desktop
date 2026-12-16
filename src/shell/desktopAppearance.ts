import { createContext } from "react";
import type { DesktopSystem } from "../../app/novaSettings";

export const DesktopAppearanceContext = createContext<{ system: DesktopSystem; dark: boolean } | null>(null);
