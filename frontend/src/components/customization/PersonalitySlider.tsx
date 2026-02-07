"use client";

import { motion } from "framer-motion";
import { useState } from "react";

interface PersonalitySliderProps {
    label: string;
    value: number;
    onChange: (value: number) => void;
    leftLabel?: string;
    rightLabel?: string;
    color?: string;
}

export default function PersonalitySlider({
    label,
    value,
    onChange,
    leftLabel = "Low",
    rightLabel = "High",
    color = "bg-red-600",
}: PersonalitySliderProps) {
    const [isDragging, setIsDragging] = useState(false);

    return (
        <div className="w-full">
            <div className="flex justify-between mb-2">
                <span className="font-medium text-sm text-white/80">{label}</span>
                <span className="font-mono text-xs text-white/50">{value}%</span>
            </div>

            <div className="relative h-12 flex items-center group">
                {/* Track */}
                <div className="absolute w-full h-1 bg-white/10 rounded-full overflow-hidden">
                    <motion.div
                        className={`h-full ${color}`}
                        style={{ width: `${value}%` }}
                    />
                </div>

                {/* Thumb */}
                <input
                    type="range"
                    min="0"
                    max="100"
                    value={value}
                    onChange={(e) => onChange(Number(e.target.value))}
                    onMouseDown={() => setIsDragging(true)}
                    onMouseUp={() => setIsDragging(false)}
                    className="absolute w-full h-full opacity-0 cursor-pointer z-10"
                />

                <motion.div
                    className={`absolute w-4 h-4 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.5)] pointer-events-none transition-shadow duration-300 ${isDragging ? "shadow-[0_0_20px_rgba(255,255,255,0.8)] scale-125" : ""
                        }`}
                    style={{ left: `calc(${value}% - 0.5rem)` }}
                    animate={{ scale: isDragging ? 1.2 : 1 }}
                />
            </div>

            <div className="flex justify-between text-[10px] text-white/30 uppercase tracking-widest mt-1">
                <span>{leftLabel}</span>
                <span>{rightLabel}</span>
            </div>
        </div>
    );
}
