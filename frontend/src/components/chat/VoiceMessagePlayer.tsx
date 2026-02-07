"use client";

import { useState, useRef, useEffect } from "react";
import { Play, Pause } from "lucide-react";
import { motion } from "framer-motion";

interface VoiceMessagePlayerProps {
    src: string;
    duration: number;
}

export default function VoiceMessagePlayer({ src, duration }: VoiceMessagePlayerProps) {
    const [isPlaying, setIsPlaying] = useState(false);
    const audioRef = useRef<HTMLAudioElement>(null);
    const [progress, setProgress] = useState(0);

    const togglePlay = () => {
        if (audioRef.current) {
            if (isPlaying) {
                audioRef.current.pause();
            } else {
                audioRef.current.play();
            }
            setIsPlaying(!isPlaying);
        }
    };

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;

        const updateProgress = () => {
            setProgress((audio.currentTime / audio.duration) * 100);
        };

        const handleEnded = () => {
            setIsPlaying(false);
            setProgress(0);
        };

        audio.addEventListener("timeupdate", updateProgress);
        audio.addEventListener("ended", handleEnded);

        return () => {
            audio.removeEventListener("timeupdate", updateProgress);
            audio.removeEventListener("ended", handleEnded);
        };
    }, []);

    return (
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 w-64">
            <button
                onClick={togglePlay}
                className="flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white"
            >
                {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
            </button>

            <div className="flex-1 flex flex-col gap-1">
                {/* Fake Waveform Visualization */}
                {/* Fake Waveform Visualization */}
                <div className="flex items-center gap-[2px] h-8">
                    {Array.from({ length: 24 }).map((_, i) => {
                        // Deterministic pseudo-random based on index
                        const h1 = (Math.sin(i * 12.34) * 0.5 + 0.5);
                        const h2 = (Math.sin(i * 45.67) * 0.5 + 0.5);
                        const h3 = (Math.sin(i * 89.01) * 0.5 + 0.5);

                        return (
                            <motion.div
                                key={i}
                                className="w-1 bg-white/40 rounded-full"
                                initial={{ height: 4 + h1 * 16 }}
                                animate={isPlaying ? {
                                    height: [4 + h1 * 10, 12 + h2 * 18, 4 + h3 * 10]
                                } : { height: 4 + h1 * 12 }}
                                transition={{
                                    duration: 0.5,
                                    repeat: Infinity,
                                    ease: "easeInOut",
                                    delay: i * 0.05,
                                }}
                                style={{
                                    opacity: i / 24 < progress / 100 ? 1 : 0.4
                                }}
                            />
                        )
                    })}
                </div>
                <div className="text-[10px] text-white/50 font-mono">
                    {formatTime(duration)}
                </div>
            </div>

            <audio ref={audioRef} src={src} />
        </div>
    );
}

function formatTime(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
}
