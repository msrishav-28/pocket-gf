"use client";

import { createContext, useContext, useRef, useState } from "react";

declare global {
    interface Window {
        webkitAudioContext: typeof AudioContext;
    }
}

interface SoundContextType {
    playHover: () => void;
    playClick: () => void;
    toggleMute: () => void;
    isMuted: boolean;
}

const SoundContext = createContext<SoundContextType | null>(null);

export function SoundProvider({ children }: { children: React.ReactNode }) {
    const [isMuted, setIsMuted] = useState(false);

    // Audio contexts - creating lazily solely on client
    const audioContextRef = useRef<AudioContext | null>(null);

    const initAudio = () => {
        if (!audioContextRef.current && typeof window !== "undefined") {
            audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioContextRef.current?.state === "suspended") {
            audioContextRef.current.resume();
        }
    };

    const playOscillator = (freq: number, type: OscillatorType, duration: number, vol: number) => {
        if (isMuted || !audioContextRef.current) return;

        const ctx = audioContextRef.current;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        gain.gain.setValueAtTime(vol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        osc.stop(ctx.currentTime + duration);
    };

    const playHover = () => {
        initAudio();
        // Subtle high frequency blip
        playOscillator(800, "sine", 0.1, 0.05);
    };

    const playClick = () => {
        initAudio();
        // Lower frequency thud
        playOscillator(300, "triangle", 0.15, 0.1);
    };

    const toggleMute = () => setIsMuted(!isMuted);

    return (
        <SoundContext.Provider value={{ playHover, playClick, toggleMute, isMuted }}>
            {children}
        </SoundContext.Provider>
    );
}

export const useSound = () => {
    const context = useContext(SoundContext);
    if (!context) throw new Error("useSound must be used within a SoundProvider");
    return context;
};
