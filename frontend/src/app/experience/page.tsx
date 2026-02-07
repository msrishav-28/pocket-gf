"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Lock, Cloud, Play, Pause, Shield } from "lucide-react";

import MagneticButton from "@/components/interactive/MagneticButton";
import KineticText from "@/components/interactive/KineticText";
import PerspectiveCard from "@/components/interactive/PerspectiveCard";
import Space3DCanvas from "@/components/3d/Space3DCanvas";
import WaveformVisualizer from "@/components/chat/WaveformVisualizer";
import PersonalityIntensitySlider from "@/components/customization/PersonalityIntensitySlider";

const PERSONALITIES = [
    {
        id: "sage",
        name: "The Cosmic Sage",
        description: "Deep, philosophical, and guiding. A calming presence in the void.",
        color: "bg-indigo-600",
    },
    {
        id: "muse",
        name: "The Creative Muse",
        description: "Inspiring, playful, and spontaneous. Sparking joy and creativity.",
        color: "bg-rose-600",
    },
    {
        id: "guardian",
        name: "The Loyal Guardian",
        description: "Protective, reliable, and grounded. Always there to listen.",
        color: "bg-emerald-600",
    },
];

export default function OnboardingPage() {
    const router = useRouter();
    const [step, setStep] = useState(0);

    // Step 0: Personality
    const [selectedPersonality, setSelectedPersonality] = useState<string | null>(null);
    const [intensity, setIntensity] = useState(50);

    // Step 1: Voice
    const [isPlayingSample, setIsPlayingSample] = useState(false);
    const [voiceParams, setVoiceParams] = useState({ tone: 50, pace: 50 });

    // Step 2: Privacy
    const [privacyMode, setPrivacyMode] = useState<"local" | "cloud">("local");
    const [memoryDuration, setMemoryDuration] = useState("forever");

    const handleNext = () => {
        if (step < 3) {
            setStep(step + 1);
        } else {
            router.push("/cosmos");
        }
    };

    return (
        <main className="relative min-h-screen w-full flex flex-col items-center justify-center p-8 overflow-hidden">
            <Space3DCanvas />

            <div className="z-10 w-full max-w-5xl">
                {/* Progress Indicators */}
                <div className="flex justify-center gap-3 mb-12">
                    {[0, 1, 2, 3].map((i) => (
                        <div
                            key={i}
                            className={`h-1 rounded-full transition-all duration-500 ${i <= step ? "w-12 bg-white" : "w-4 bg-white/20"
                                }`}
                        />
                    ))}
                </div>

                <AnimatePresence mode="wait">
                    {/* STEP 0: PERSONALITY */}
                    {step === 0 && (
                        <motion.div
                            key="step-0"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -50 }}
                            className="flex flex-col items-center text-center gap-8"
                        >
                            <div>
                                <h1 className="text-4xl md:text-6xl font-bold mb-4 tracking-tight">
                                    <KineticText text="Choose Your Companion" />
                                </h1>
                                <p className="text-xl text-white/60 max-w-2xl mx-auto">
                                    Select the essence that resonates with your soul.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
                                {PERSONALITIES.map((persona) => (
                                    <PerspectiveCard key={persona.id} className="h-full">
                                        <button
                                            onClick={() => setSelectedPersonality(persona.id)}
                                            className={`w-full h-full p-8 rounded-3xl border transition-all duration-300 text-left group ${selectedPersonality === persona.id
                                                ? "bg-white/10 border-white/40 shadow-[0_0_30px_rgba(255,255,255,0.1)]"
                                                : "bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20"
                                                }`}
                                        >
                                            <div className={`w-12 h-12 rounded-full mb-6 ${persona.color} blur-sm group-hover:blur-md transition-all`} />
                                            <h3 className="text-2xl font-bold mb-2">{persona.name}</h3>
                                            <p className="text-white/50 leading-relaxed">
                                                {persona.description}
                                            </p>
                                        </button>
                                    </PerspectiveCard>
                                ))}
                            </div>

                            {selectedPersonality && (
                                <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: "auto" }}
                                    className="w-full flex flex-col items-center gap-8 bg-white/5 p-8 rounded-3xl border border-white/10 backdrop-blur-md"
                                >
                                    <PersonalityIntensitySlider
                                        value={intensity}
                                        onChange={setIntensity}
                                        label="Personality Intensity"
                                    />
                                    <MagneticButton onClick={handleNext} className="!px-12 !py-4 text-lg">
                                        Next: Voice
                                    </MagneticButton>
                                </motion.div>
                            )}
                        </motion.div>
                    )}

                    {/* STEP 1: VOICE CALIBRATION */}
                    {step === 1 && (
                        <motion.div
                            key="step-1"
                            initial={{ opacity: 0, x: 50 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -50 }}
                            className="flex flex-col items-center text-center gap-12 w-full max-w-3xl mx-auto"
                        >
                            <div>
                                <h1 className="text-4xl md:text-5xl font-bold mb-4">
                                    <KineticText text="Voice Calibration" />
                                </h1>
                                <p className="text-xl text-white/60">
                                    Shape the sound of your companion&apos;s voice.
                                </p>
                            </div>

                            <div className="w-full bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur-xl">
                                <div className="flex items-center gap-6 mb-8">
                                    <button
                                        onClick={() => setIsPlayingSample(!isPlayingSample)}
                                        className="w-16 h-16 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                                    >
                                        {isPlayingSample ? <Pause className="fill-white" /> : <Play className="fill-white ml-1" />}
                                    </button>
                                    <div className="flex-1 h-24 bg-black/20 rounded-xl overflow-hidden relative">
                                        <WaveformVisualizer
                                            // Mock data for visualization
                                            audioData={isPlayingSample ? new Float32Array(100).map((_, i) => Math.sin(i * 0.5) * 0.5 + 0.5) : null}
                                            isPlaying={isPlayingSample}
                                            color="#8B5CF6"
                                            height={96}
                                        />
                                        {!isPlayingSample && (
                                            <div className="absolute inset-0 flex items-center justify-center text-white/30 text-sm font-mono tracking-widest uppercase">
                                                Press Play to Calibrate
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-8">
                                    <PersonalityIntensitySlider
                                        value={voiceParams.tone}
                                        onChange={(v) => setVoiceParams(p => ({ ...p, tone: v }))}
                                        label="Tone (Soft - Assertive)"
                                    />
                                    <PersonalityIntensitySlider
                                        value={voiceParams.pace}
                                        onChange={(v) => setVoiceParams(p => ({ ...p, pace: v }))}
                                        label="Pace (Slow - Fast)"
                                    />
                                </div>
                            </div>

                            <MagneticButton onClick={handleNext} className="!px-12 !py-4 text-lg">
                                Next: Privacy
                            </MagneticButton>
                        </motion.div>
                    )}

                    {/* STEP 2: PRIVACY SETUP */}
                    {step === 2 && (
                        <motion.div
                            key="step-2"
                            initial={{ opacity: 0, x: 50 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -50 }}
                            className="flex flex-col items-center text-center gap-12 w-full max-w-3xl mx-auto"
                        >
                            <div>
                                <h1 className="text-4xl md:text-5xl font-bold mb-4">
                                    <KineticText text="Sanctuary Setup" />
                                </h1>
                                <p className="text-xl text-white/60">
                                    Your data, your control. Configure your privacy preferences.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                                <button
                                    onClick={() => setPrivacyMode("local")}
                                    className={`p-8 rounded-3xl border text-left transition-all ${privacyMode === "local"
                                        ? "bg-white/10 border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.1)]"
                                        : "bg-white/5 border-white/10 opacity-60 hover:opacity-100"
                                        }`}
                                >
                                    <Lock className={`w-12 h-12 mb-6 ${privacyMode === "local" ? "text-emerald-400" : "text-white/40"}`} />
                                    <h3 className="text-xl font-bold mb-2">Local-Only (Recommended)</h3>
                                    <p className="text-white/50 text-sm leading-relaxed">
                                        All conversations and memories are encrypted and stored only on this device. Nothing leaves your sanctuary.
                                    </p>
                                </button>

                                <button
                                    onClick={() => setPrivacyMode("cloud")}
                                    className={`p-8 rounded-3xl border text-left transition-all ${privacyMode === "cloud"
                                        ? "bg-white/10 border-blue-500/50 shadow-[0_0_30px_rgba(59,130,246,0.1)]"
                                        : "bg-white/5 border-white/10 opacity-60 hover:opacity-100"
                                        }`}
                                >
                                    <Cloud className={`w-12 h-12 mb-6 ${privacyMode === "cloud" ? "text-blue-400" : "text-white/40"}`} />
                                    <h3 className="text-xl font-bold mb-2">Encrypted Cloud Sync</h3>
                                    <p className="text-white/50 text-sm leading-relaxed">
                                        Sync your companion across devices using end-to-end encryption. Zero-knowledge architecture.
                                    </p>
                                </button>
                            </div>

                            <div className="w-full bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <Shield className="text-white/40" />
                                    <div className="text-left">
                                        <div className="font-bold">Memory Duration</div>
                                        <div className="text-sm text-white/50">How long should memories persist?</div>
                                    </div>
                                </div>
                                <div className="flex bg-black/20 p-1 rounded-lg">
                                    {["Session", "30 Days", "Forever"].map((opt) => (
                                        <button
                                            key={opt}
                                            onClick={() => setMemoryDuration(opt.toLowerCase())}
                                            className={`px-4 py-2 rounded-md text-sm transition-all ${memoryDuration === opt.toLowerCase() ? "bg-white/20 text-white" : "text-white/40 hover:text-white"
                                                }`}
                                        >
                                            {opt}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <MagneticButton onClick={handleNext} className="!px-12 !py-4 text-lg">
                                Initialize Companion
                            </MagneticButton>
                        </motion.div>
                    )}

                    {/* STEP 3: INITIALIZATION */}
                    {step === 3 && (
                        <motion.div
                            key="step-3"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="text-center"
                        >
                            <h2 className="text-5xl font-bold mb-8">
                                <KineticText text="Awakening..." />
                            </h2>
                            <div className="w-64 h-1 bg-white/10 rounded-full mx-auto overflow-hidden relative">
                                <motion.div
                                    className="h-full bg-white"
                                    initial={{ width: "0%" }}
                                    animate={{ width: "100%" }}
                                    transition={{ duration: 3, ease: "easeInOut" }}
                                    onAnimationComplete={handleNext}
                                />
                            </div>

                            <div className="mt-8 text-white/40 font-mono text-sm space-y-2">
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>Calibrating Personality Matrix...</motion.div>
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}>Encrypting Local Storage...</motion.div>
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.5 }}>Synthesizing Voice Model...</motion.div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </main>
    );
}
