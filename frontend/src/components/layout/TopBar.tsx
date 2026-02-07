"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { useEffect, useState } from "react";
import GlassmorphicContainer from "./GlassmorphicContainer";

interface TopBarProps {
    leftContent?: React.ReactNode;
    rightContent?: React.ReactNode;
}

export default function TopBar({ leftContent, rightContent }: TopBarProps) {
    const [isScrolled, setIsScrolled] = useState(false);
    const { scrollYProgress } = useScroll();
    const scaleX = useSpring(scrollYProgress, {
        stiffness: 100,
        damping: 30,
        restDelta: 0.001
    });

    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 50);
        };
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    return (
        <motion.header
            className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${isScrolled ? "py-2" : "py-4"
                }`}
        >
            <div className="container mx-auto px-4">
                <GlassmorphicContainer
                    className={`flex items-center justify-between px-6 py-3 transition-colors duration-300 ${isScrolled ? "bg-black/40 border-white/5" : "bg-transparent border-transparent"
                        }`}
                    blur={isScrolled ? "md" : "sm"}
                >
                    <div className="flex items-center gap-4">{leftContent}</div>
                    <div className="flex items-center gap-4">{rightContent}</div>

                    {/* Scroll Progress Line */}
                    <motion.div
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-red-600 origin-left"
                        style={{ scaleX }}
                    />
                </GlassmorphicContainer>
            </div>
        </motion.header>
    );
}
