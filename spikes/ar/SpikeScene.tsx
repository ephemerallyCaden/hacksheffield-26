import { useEffect, useRef, useState } from "react";
import {
  Viro3DObject,
  ViroAmbientLight,
  ViroAnchor,
  ViroAnimations,
  ViroARPlane,
  ViroARScene,
  ViroDirectionalLight,
  ViroTrackingState,
  ViroTrackingStateConstants,
} from "@reactvision/react-viro";

const duck = require("./assets/rubber-duck.glb");

// rubber-duck.glb is 0.487 m tall with its origin at the base; 0.25 makes it ~12 cm.
const SIZE = 0.25;
const BOB_HEIGHT = 0.015;

ViroAnimations.registerAnimations({
  popUp: {
    duration: 260,
    easing: "EaseOut",
    properties: { scaleX: SIZE * 1.15, scaleY: SIZE * 1.15, scaleZ: SIZE * 1.15 },
  },
  popSettle: {
    duration: 160,
    easing: "EaseInEaseOut",
    properties: { scaleX: SIZE, scaleY: SIZE, scaleZ: SIZE },
  },
  pop: [["popUp", "popSettle"]],
  bobUp: { duration: 900, easing: "EaseInEaseOut", properties: { positionY: BOB_HEIGHT } },
  bobDown: { duration: 900, easing: "EaseInEaseOut", properties: { positionY: 0 } },
  bob: [["bobUp", "bobDown"]],
});

type Phase = "waiting" | "loading" | "pop" | "bob";

function since(t0: number) {
  const now = Date.now();
  return `${now} (+${now - t0} ms)`;
}

export function SpikeScene() {
  const t0 = useRef(Date.now());
  const trackingNormal = useRef(false);
  const firstSurface = useRef(false);
  const [phase, setPhase] = useState<Phase>("waiting");

  useEffect(() => {
    console.log(`AR-SPIKE session-start ${t0.current}`);
  }, []);

  const onTrackingUpdated = (state: ViroTrackingState) => {
    console.log(`AR-SPIKE tracking ${state} ${since(t0.current)}`);
    if (state === ViroTrackingStateConstants.TRACKING_NORMAL && !trackingNormal.current) {
      trackingNormal.current = true;
      console.log(`AR-SPIKE tracking-normal ${since(t0.current)}`);
    }
  };

  const onSceneAnchorFound = (anchor: ViroAnchor) => {
    console.log(
      `AR-SPIKE anchor ${anchor.type} ${anchor.alignment ?? "-"} ${anchor.width ?? "-"}x${anchor.height ?? "-"} ${since(t0.current)}`,
    );
    if (anchor.type === "plane" && !firstSurface.current) {
      firstSurface.current = true;
      console.log(`AR-SPIKE first-surface ${since(t0.current)}`);
    }
  };

  const onPlaneAttached = (anchor: ViroAnchor) => {
    console.log(`AR-SPIKE plane-attached ${anchor.alignment ?? "-"} ${since(t0.current)}`);
    setPhase((p) => (p === "waiting" ? "loading" : p));
  };

  const scale: [number, number, number] =
    phase === "bob" ? [SIZE, SIZE, SIZE] : [0, 0, 0];

  return (
    <ViroARScene onTrackingUpdated={onTrackingUpdated} onAnchorFound={onSceneAnchorFound}>
      <ViroAmbientLight color="#ffffff" intensity={600} />
      <ViroDirectionalLight color="#ffffff" direction={[0.3, -1, -0.4]} intensity={800} />
      <ViroARPlane alignment="Horizontal" minWidth={0.1} minHeight={0.1} onAnchorFound={onPlaneAttached}>
        {phase !== "waiting" && (
          <Viro3DObject
            source={duck}
            type="GLB"
            position={[0, 0, 0]}
            scale={scale}
            onLoadEnd={() => {
              console.log(`AR-SPIKE model-shown ${since(t0.current)}`);
              setPhase("pop");
            }}
            onError={(e) => console.log(`AR-SPIKE model-error ${JSON.stringify(e.nativeEvent)}`)}
            animation={
              phase === "bob"
                ? { name: "bob", run: true, loop: true }
                : {
                    name: "pop",
                    run: phase === "pop",
                    loop: false,
                    onFinish: () => {
                      console.log(`AR-SPIKE pop-done ${since(t0.current)}`);
                      setPhase("bob");
                    },
                  }
            }
          />
        )}
      </ViroARPlane>
    </ViroARScene>
  );
}
