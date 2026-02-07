"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";

interface PersonalityIntensitySliderProps {
    value: number; // 0 to 100
    onChange: (value: number) => void;
    label?: string;
    className?: string;
}

export default function PersonalityIntensitySlider({
    value,
    onChange,
    label = "Intensity",
    className = "",
}: PersonalityIntensitySliderProps) {
    const trackRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);

    // Convert 0-100 value to percentage string for display
    const percentage = Math.min(100, Math.max(0, value));

    // Magnetic snap points
    const snapPoints = [0, 25, 50, 75, 100];

    const handlePointerDown = (e: React.PointerEvent) => {
        setIsDragging(true);
        updateValueFromPointer(e.clientX);
        trackRef.current?.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (!isDragging) return;
        updateValueFromPointer(e.clientX);
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        setIsDragging(false);
        trackRef.current?.releasePointerCapture(e.pointerId);

        // Optional: Snap on release
        const closestSnap = snapPoints.reduce((prev, curr) =>
            Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
        );

        if (Math.abs(closestSnap - value) < 5) {
            onChange(closestSnap);
        }
    };

    const updateValueFromPointer = (clientX: number) => {
        if (!trackRef.current) return;

        const rect = trackRef.current.getBoundingClientRect();
        const rawPercent = ((clientX - rect.left) / rect.width) * 100;
        const clamped = Math.min(100, Math.max(0, rawPercent));

        onChange(Math.round(clamped));
    };

    // Calculate intensity textual feedback
    const getIntensityLabel = (val: number) => {
        if (val < 20) return "Subtle";
        if (val < 40) return "Mild";
        if (val < 60) return "Balanced";
        if (val < 80) return "Strong";
        return "Intense";
    };

    return (
        <div className={`w-full max-w-md ${className}`}>
            <div className="flex justify-between items-end mb-4">
                <span className="text-sm font-medium text-white/80 uppercase tracking-widest">{label}</span>
                <span className="text-xs font-mono text-white/50">{getIntensityLabel(value)} ({value}%)</span>
            </div>

            <div
                ref={trackRef}
                className="relative h-12 flex items-center cursor-pointer group"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
            >
                {/* Track Background */}
                <div className="absolute inset-0 h-1.5 bg-white/10 rounded-full overflow-hidden top-1/2 -translate-y-1/2">
                    {/* Gradient Fill */}
                    <motion.div
                        className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-red-500"
                        style={{ width: `${percentage}%` }}
                    />
                </div>

                {/* Snap Points */}
                {snapPoints.map((point) => (
                    <div
                        key={point}
                        className={`absolute w-1 h-1 rounded-full top-1/2 -translate-y-1/2 transition-colors duration-300 ${percentage >= point ? "bg-white" : "bg-white/20"
                            }`}
                        style={{ left: `${point}%` }}
                    />
                ))}

                {/* Thumb */}
                <motion.div
                    className="absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.3)] z-10 flex items-center justify-center"
                    style={{ left: `${percentage}%` }}
                    initial={false}
                    animate={{
                        scale: isDragging ? 1.2 : 1,
                        x: "-50%"
                    }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                >
                    <div className="w-2 h-2 rounded-full bg-black/50" />
                </motion.div>

                {/* Hover Glow */}
                <div
                    className="absolute top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/5 blur-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                    style={{
                        left: `${percentage}%`,
                        transform: "translate(-50%, -50%)"
                    }}
                />
            </div>
        </div>
    );
}
