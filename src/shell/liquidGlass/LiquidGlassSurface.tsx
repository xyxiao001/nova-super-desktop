"use client";

import { DesktopAppearanceContext } from "../desktopAppearance";
import { lazy, Suspense, useContext } from "react";

const LiquidGlassLayer = lazy(() => import("./LiquidGlassLayer"));

export default function LiquidGlassSurface({ interactive = false, live = false }: {
  interactive?: boolean;
  live?: boolean;
}) {
  const theme = useContext(DesktopAppearanceContext);
  if (theme?.system !== "macos") return null;
  return <Suspense fallback={null}>
    <LiquidGlassLayer dark={theme.dark} interactive={interactive} live={live}/>
  </Suspense>;
}
