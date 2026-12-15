import React from "react";
import { Composition } from "remotion";
import guionRaw from "../public/guion.json";
import { GuionConfig } from "./guionData";
import { VideoVerticalAutomatizado } from "./VideoVerticalAutomatizado";

const guion = guionRaw as GuionConfig;
const FPS = 30;
const duracionFrames = Math.max(
  30,
  Math.round(((guion && guion.duracionSeg) || 15) * FPS)
);

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="VideoVerticalAutomatizado"
        component={VideoVerticalAutomatizado}
        durationInFrames={duracionFrames}
        fps={FPS}
        width={1080}
        height={1920}
      />
    </>
  );
};
