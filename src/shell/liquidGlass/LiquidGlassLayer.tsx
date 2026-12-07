"use client";

import { useLayoutEffect, useRef } from "react";
import { GlassLayer, type GlassOptics } from "./vendor/glass-layer";

// The upstream engine stays verbatim; NOVA's material is configured through its public optics.
const optics: GlassOptics = {
  bendMode: "bezel", refraction: 1.8, bendDepth: .38,
  dispersion: .65, zoom: 1.025, rimShine: .7,
  saturation: 1.2, frostMix: .25, light: 1.15,
  cursorLight: true, shadow: .6,
  borderColor: "#ffffff", borderAlpha: .38, borderWidth: .8,
};

export default function LiquidGlassLayer({ dark, interactive, live }: {
  dark: boolean;
  interactive: boolean;
  live: boolean;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const host = marker.current!.parentElement!;
    host.setAttribute("data-glass-host", "");
    return () => { host.removeAttribute("data-glass-host"); };
  }, []);

  return <>
    <GlassLayer material="clear" tint={dark ? .3 : .24} blur={1.5}
      backdrop=".super-desktop" live={live} swell={interactive} pull={false}
      optics={{ ...optics, tintColor: dark ? "#15273b" : "#eaf8ff" }}/>
    <span hidden ref={marker} aria-hidden="true"/>
  </>;
}
