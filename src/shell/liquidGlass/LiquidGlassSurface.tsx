"use client";

import { createContext, lazy, Suspense, useContext } from "react";

const LiquidGlassLayer = lazy(() => import("./LiquidGlassLayer"));
export const LiquidGlassContext = createContext<{ dark: boolean } | null>(null);

export default function LiquidGlassSurface({ interactive = false, live = false }: {
  interactive?: boolean;
  live?: boolean;
}) {
  const theme = useContext(LiquidGlassContext);
  if (!theme) return null;
  return <Suspense fallback={null}>
    <LiquidGlassLayer dark={theme.dark} interactive={interactive} live={live}/>
  </Suspense>;
}
