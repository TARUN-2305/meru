import { Composition } from "remotion";
import { MeruLaunch } from "./MeruLaunch";
import { CUTS, FPS, s } from "./theme";

export function Root() {
  return <Composition id="MeruLaunch" component={MeruLaunch} durationInFrames={s(CUTS.total)} fps={FPS} width={1920} height={1080} />;
}
