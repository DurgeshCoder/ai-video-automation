import React, { useRef, useLayoutEffect, useState } from "react";
import { cancelRender, useCurrentFrame } from "remotion";
import { fitContent } from "../domain/layout";
export function FittedContent({ children }: { children: React.ReactNode }) {
  const frame = useCurrentFrame();
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    try {
      if (outer.current && inner.current)
        setScale(
          fitContent(outer.current.clientHeight, inner.current.scrollHeight),
        );
    } catch (error) {
      cancelRender(error instanceof Error ? error : new Error(String(error)));
    }
  }, [frame, children]);
  return (
    <div
      ref={outer}
      style={{ height: "100%", width: "100%", position: "relative" }}
    >
      <div
        ref={inner}
        style={{
          position: "absolute",
          top: "50%",
          width: "100%",
          transform: `translateY(-50%) scale(${scale})`,
          transformOrigin: "center center",
        }}
      >
        {children}
      </div>
    </div>
  );
}
