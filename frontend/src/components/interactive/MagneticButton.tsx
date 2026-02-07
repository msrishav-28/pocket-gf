"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { calculateMagneticPull } from "@/lib/utils/physics";
import { SPRING_CONFIG } from "@/lib/utils/animations";

interface MagneticButtonProps {
    children: React.ReactNode;
    onClick?: () => void;
    className?: string;
    strength?: number;
}

export default function MagneticButton({
    children,
    onClick,
    className = "",
    strength = 150,
}: MagneticButtonProps) {
    const ref = useRef<HTMLButtonElement>(null);
    const [position, setPosition] = useState({ x: 0, y: 0 });

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const { clientX, clientY } = e;
        const { left, top, width, height } = ref.current!.getBoundingClientRect();

        const pull = calculateMagneticPull(
            clientX,
            clientY,
            left,
            top,
            width,
            height,
            strength
        );

        setPosition(pull);
    };

    const handleMouseLeave = () => {
        setPosition({ x: 0, y: 0 });
    };

    return (
        <motion.button
            ref={ref}
            className={`relative px-8 py-4 rounded-full bg-[#DC2626] text-white font-medium tracking-wide uppercase text-sm ${className}`}
            onClick={onClick}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            animate={{ x: position.x, y: position.y }}
            transition={{ type: "spring", ...SPRING_CONFIG.magnetic }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
        >
            <span className="relative z-10">{children}</span>
            {/* Glow Effect */}
            <div className="absolute inset-0 rounded-full bg-red-500 blur-xl opacity-0 hover:opacity-40 transition-opacity duration-300" />
        </motion.button>
    );
}
