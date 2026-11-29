import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { FX_DEFINITIONS } from "./local-fx-cards";

/*
 * 批量静帧渲染入口（仅用于质检：把每张 fx 卡按 defaultProps 渲染成 PNG）。
 * 用法见 _scratch/20260924_fxcheck/render_all.js
 */

const StillCard: React.FC<{ cardId: string }> = ({ cardId }) => {
  const def = FX_DEFINITIONS.find((d) => d.id === cardId);
  const Comp = def?.component as
    | React.ComponentType<Record<string, unknown>>
    | undefined;
  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0f0d" }}>
      {def && Comp ? (
        <AbsoluteFill
          style={{
            transform: `translate(${(1920 - def.bounds.width) / 2}px, ${
              (1080 - def.bounds.height) / 2
            }px)`,
            transformOrigin: "0 0",
          }}
        >
          <Comp
            {...def.defaultProps}
            backgroundOpacity={0.9}
            instanceDuration={def.durationInFrames}
          />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill
          style={{
            color: "#fff",
            fontSize: 60,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          UNKNOWN CARD: {cardId}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

const Root = () => (
  <Composition
    id="StillCard"
    component={StillCard}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={200}
    defaultProps={{ cardId: "KanvisCaptionBar" }}
    calculateMetadata={({ props }) => ({ props })}
  />
);

registerRoot(Root);
