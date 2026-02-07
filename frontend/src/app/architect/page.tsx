"use client";

import { useState } from "react";
import Space3DCanvas from "@/components/3d/Space3DCanvas";
import TopBar from "@/components/layout/TopBar";
import GlassmorphicContainer from "@/components/layout/GlassmorphicContainer";
import PersonalitySlider from "@/components/customization/PersonalitySlider";
import AvatarCustomizer3D from "@/components/customization/AvatarCustomizer3D";
import KineticText from "@/components/interactive/KineticText";

export default function ArchitectPage() {
    const [traits, setTraits] = useState({
        warmth: 75,
        curiosity: 60,
        humor: 40,
        intensity: 80,
    });

    const [primaryColor, setPrimaryColor] = useState("#DC2626");

    return (
        <main className="relative min-h-screen w-full bg-[#0E0E0E] overflow-y-auto pb-20">
            <Space3DCanvas />

            <TopBar
                leftContent={
                    <div className="flex items-center gap-2">
                        <span className="w-2 h-2 bg-white rounded-full" />
                        <span className="uppercase tracking-widest font-bold text-sm">Architect Studio</span>
                    </div>
                }
            />

            <div className="container mx-auto px-4 pt-24 grid grid-cols-1 lg:grid-cols-2 gap-12">
                {/* Left Column: Visuals */}
                <div className="space-y-8">
                    <div>
                        <h1 className="text-5xl font-display font-bold mb-4">
                            <KineticText text="Design Life" />
                        </h1>
                        <p className="text-white/60 text-lg">
                            Sculpt the essence of your companion. Every parameter shifts the gravitational pull of their personality.
                        </p>
                    </div>

                    <AvatarCustomizer3D primaryColor={primaryColor} />

                    {/* Color Selector */}
                    <GlassmorphicContainer className="p-6">
                        <h3 className="text-sm font-bold uppercase tracking-widest mb-4">Core Resonance</h3>
                        <div className="flex gap-4">
                            {["#DC2626", "#8B5CF6", "#10B981", "#F59E0B", "#3B82F6"].map((color) => (
                                <button
                                    key={color}
                                    onClick={() => setPrimaryColor(color)}
                                    className={`w-10 h-10 rounded-full border-2 transition-all ${primaryColor === color ? "border-white scale-110 shadow-[0_0_15px_rgba(255,255,255,0.5)]" : "border-transparent"
                                        }`}
                                    style={{ backgroundColor: color }}
                                />
                            ))}
                        </div>
                    </GlassmorphicContainer>
                </div>

                {/* Right Column: Traits */}
                <div className="space-y-6">
                    <GlassmorphicContainer className="p-8 h-full">
                        <h2 className="text-2xl font-bold mb-8">Personality Matrix</h2>

                        <div className="space-y-8">
                            <PersonalitySlider
                                label="Warmth vs. Stoicism"
                                value={traits.warmth}
                                onChange={(v) => setTraits({ ...traits, warmth: v })}
                                leftLabel="Stoic"
                                rightLabel="Warm"
                                color="bg-orange-500"
                            />
                            <PersonalitySlider
                                label="Curiosity vs. Focus"
                                value={traits.curiosity}
                                onChange={(v) => setTraits({ ...traits, curiosity: v })}
                                leftLabel="Focused"
                                rightLabel="Curious"
                                color="bg-blue-500"
                            />
                            <PersonalitySlider
                                label="Humor vs. Seriousness"
                                value={traits.humor}
                                onChange={(v) => setTraits({ ...traits, humor: v })}
                                leftLabel="Serious"
                                rightLabel="Playful"
                                color="bg-yellow-500"
                            />
                            <PersonalitySlider
                                label="Emotional Intensity"
                                value={traits.intensity}
                                onChange={(v) => setTraits({ ...traits, intensity: v })}
                                leftLabel="Calm"
                                rightLabel="Intense"
                                color="bg-red-600"
                            />
                        </div>

                        <div className="mt-12 p-4 bg-white/5 rounded-xl border border-white/5">
                            <h4 className="text-xs uppercase tracking-widest text-white/40 mb-2">Predicted Archetype</h4>
                            <p className="text-xl font-display font-medium">The Passionate Explorer</p>
                            <p className="text-sm text-white/50 mt-1">High intensity combined with curiosity creates a companion who seeks deep emotional adventures.</p>
                        </div>
                    </GlassmorphicContainer>
                </div>
            </div>
        </main>
    );
}
