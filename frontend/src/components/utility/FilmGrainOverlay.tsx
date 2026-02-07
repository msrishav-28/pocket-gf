"use client";

export default function FilmGrainOverlay({ opacity = 0.05 }: { opacity?: number }) {
    return (
        <div
            className="pointer-events-none fixed inset-0 z-[100] mix-blend-overlay"
            style={{ opacity }}
        >
            <svg className="h-full w-full">
                <filter id="noiseFilter">
                    <feTurbulence
                        type="fractalNoise"
                        baseFrequency="0.80"
                        numOctaves="3"
                        stitchTiles="stitch"
                    />
                </filter>
                <rect width="100%" height="100%" filter="url(#noiseFilter)" />
            </svg>
        </div>
    );
}
