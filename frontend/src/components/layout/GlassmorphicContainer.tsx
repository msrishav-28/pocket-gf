"use client";

import { motion } from "framer-motion";

interface GlassmorphicContainerProps {
    children: React.ReactNode;
    className?: string;
    blur?: "sm" | "md" | "lg" | "xl" | "2xl";
    opacity?: number;
}

export default function GlassmorphicContainer({
    children,
    className = "",
    blur = "xl",
    opacity = 10,
}: GlassmorphicContainerProps) {
    return (
        <motion.div
            className={`relative overflow-hidden rounded-2xl border border-white/10 shadow-lg backdrop-blur-xl bg-white/5 ${className}`}
            style={{
                backdropFilter: `blur(var(--blur-${blur}))`,
            }}
        >
            <div
                className="absolute inset-0 pointer-events-none"
                style={{ backgroundColor: `rgba(255, 255, 255, ${opacity / 100})` }}
            />
            <div className="relative z-10">{children}</div>
        </motion.div>
    );
}
