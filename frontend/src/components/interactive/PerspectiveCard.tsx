"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { calculateTilt } from "@/lib/utils/physics";

interface PerspectiveCardProps {
    children: React.ReactNode;
    className?: string;
    maxRotation?: number;
}

export default function PerspectiveCard({
    children,
    className = "",
    maxRotation = 15,
}: PerspectiveCardProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [rotation, setRotation] = useState({ rotateX: 0, rotateY: 0 });

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!ref.current) return;

        // Use the utility function to calculate tilt
        const { clientX, clientY } = e;
        const rect = ref.current.getBoundingClientRect();

        const tilt = calculateTilt(
            clientX,
            clientY,
            rect,
            maxRotation
        );

        setRotation({ rotateX: tilt.rotateX, rotateY: tilt.rotateY });
    };

    const handleMouseLeave = () => {
        setRotation({ rotateX: 0, rotateY: 0 });
    };

    return (
        <motion.div
            ref={ref}
            className={`relative transform-style-3d perspective-1000 ${className}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            animate={{
                rotateX: rotation.rotateX,
                rotateY: rotation.rotateY,
            }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
        >
            <div
                className="w-full h-full transform-style-3d"
                style={{ transform: "translateZ(20px)" }}
            >
                {children}
            </div>
        </motion.div>
    );
}
