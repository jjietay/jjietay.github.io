"use client";
// Story beats: self-contained effects that show what the tank does.
//   TrackPrints - MOVE: the track prints that keep the whole trip on the floor
import TrackPrints from "./TrackPrints";

export default function Beats({ progress }: { progress: React.RefObject<number> }) {
  return <TrackPrints progress={progress} />;
}
