"use client";

import { Play } from "lucide-react";
import { useRef, useState } from "react";

/* The intro film under the hero. It shows its first frame with one play
   button; pressing it plays with sound and the browser's own controls. The
   file is only fetched on play. */
export function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  const play = () => {
    setStarted(true);
    void ref.current?.play();
  };

  return (
    <div className="relative mx-auto w-full max-w-[1120px] overflow-hidden rounded-[20px] border border-line bg-soft p-1.5 md:rounded-[28px] md:p-2.5">
      <div className="relative aspect-video overflow-hidden rounded-[15px] bg-white md:rounded-[20px]">
        <video
          ref={ref}
          src="/landing/intro.mp4"
          poster="/landing/intro-poster.jpg"
          preload="none"
          playsInline
          controls={started}
          aria-label="Introducing Noni"
          className="block h-full w-full object-cover"
        />
        {started ? null : (
          <button
            type="button"
            onClick={play}
            aria-label="Play video"
            className="group absolute inset-0 flex cursor-pointer items-center justify-center border-none bg-transparent"
          >
            <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-ink text-white transition-colors duration-150 group-hover:bg-ink-soft md:h-[96px] md:w-[96px]">
              <Play className="ml-1 h-7 w-7 md:h-9 md:w-9" fill="currentColor" strokeWidth={0} />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
