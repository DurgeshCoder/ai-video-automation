import React, { createContext, useContext } from "react";
import { useCurrentFrame } from "remotion";
import { defaultConfig, type VideoConfig } from "../domain/config";
export const DesignContext = createContext<VideoConfig>(defaultConfig);
export const useDesign = () => useContext(DesignContext);
export function useMotionFrame() {
  const frame = useCurrentFrame();
  const config = useDesign();
  return config.motion.enabled ? frame : 10000;
}
export function themeVariables(config: VideoConfig): React.CSSProperties {
  return Object.fromEntries(
    Object.entries(config.theme).map(([key, value]) => [`--${key}`, value]),
  ) as React.CSSProperties;
}
