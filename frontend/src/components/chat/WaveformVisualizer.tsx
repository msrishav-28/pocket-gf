"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";

interface WaveformVisualizerProps {
    audioData?: Float32Array | null;
    isPlaying?: boolean;
    color?: string;
    height?: number;
    className?: string;
}

export default function WaveformVisualizer({
    audioData,
    isPlaying = false,
    color = "#DC2626",
    height = 60,
    className = "",
}: WaveformVisualizerProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isLowPower = !audioData || audioData.length === 0;

    // Canvas Rendering for High Fidelity
    useEffect(() => {
        if (isLowPower || !canvasRef.current || !audioData) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        let animationFrameId: number;


        const render = () => {
            const width = canvas.width;
            const h = canvas.height;

            ctx.clearRect(0, 0, width, h);
            ctx.fillStyle = color;

            const barWidth = 4;
            const gap = 2;
            const totalBars = Math.floor(width / (barWidth + gap));
            const step = Math.floor(audioData.length / totalBars);

            for (let i = 0; i < totalBars; i++) {
                // Get amplitude for this bar
                const dataIndex = Math.floor(i * step);
                let amplitude = Math.abs(audioData[dataIndex] || 0);

                // Animate if playing
                if (isPlaying) {
                    // Add subtle movement
                    const time = Date.now() * 0.005;
                    amplitude += Math.sin(time + i * 0.1) * 0.1;
                }

                // Clamp
                amplitude = Math.max(0.1, Math.min(1, amplitude));

                const barHeight = amplitude * h;
                const x = i * (barWidth + gap);
                const y = (h - barHeight) / 2;

                // Rounded Rect
                ctx.beginPath();
                ctx.roundRect(x, y, barWidth, barHeight, 2);
                ctx.fill();
            }

            if (isPlaying) {
                animationFrameId = requestAnimationFrame(render);
            }
        };

        // Initial paint
        render();

        return () => {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
        };
    }, [audioData, isPlaying, isLowPower, color]);

    // Handle resize
    useEffect(() => {
        if (canvasRef.current) {
            const parent = canvasRef.current.parentElement;
            if (parent) {
                canvasRef.current.width = parent.clientWidth;
                canvasRef.current.height = height;
            }
        }
    }, [height]);

    if (isLowPower) {
        return (
            <div className={`flex items-center gap-1 h-[${height}px] w-full overflow-hidden ${className}`}>
                {Array.from({ length: 40 }).map((_, i) => {
                    // Deterministic height seed
                    const seed = Math.sin(i * 1337);
                    const initialHeight = 20 + Math.abs(seed) * 60 + "%";

                    return (
                        <motion.div
                            key={i}
                            className="flex-1 bg-white/20 rounded-full"
                            style={{
                                backgroundColor: color,
                                opacity: 0.6
                            }}
                            initial={{ height: initialHeight }}
                            animate={isPlaying ? {
                                height: ["20%", "80%", "40%", "90%", "30%"],
                                opacity: [0.5, 1, 0.5]
                            } : { height: initialHeight, opacity: 0.6 }}
                            transition={{
                                duration: 1.5,
                                repeat: Infinity,
                                ease: "easeInOut",
                                delay: i * 0.05,
                                repeatType: "mirror"
                            }}
                        />
                    );
                })}
            </div>
        );
    }

    return (
        <canvas
            ref={canvasRef}
            className={`w-full h-full ${className}`}
            style={{ height }}
        />
    );
}
