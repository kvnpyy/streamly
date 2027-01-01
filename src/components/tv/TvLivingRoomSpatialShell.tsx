"use client";

import { useTvBrowser } from "@/components/TvBrowserProvider";
import { handleTvLivingRoomSpatialCapture } from "@/lib/tv-living-room-spatial";
import { useTvSimpleMode } from "@/lib/tv-simple-mode";
import { useCallback, type ReactNode } from "react";

export function TvLivingRoomSpatialShell({ children }: { children: ReactNode }) {
  const tv = useTvBrowser();
  const tvSimple = useTvSimpleMode();
  const onKeyDownCapture = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    handleTvLivingRoomSpatialCapture(e.nativeEvent);
  }, []);

  if (!tv || !tvSimple) return <>{children}</>;

  return (
    <div
      className="flex flex-col flex-1 min-h-0 min-w-0"
      onKeyDownCapture={onKeyDownCapture}
    >
      {children}
    </div>
  );
}