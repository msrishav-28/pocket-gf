"use client";

import { Shield, Database, Eraser, Download, Lock } from "lucide-react";
import Space3DCanvas from "@/components/3d/Space3DCanvas";
import TopBar from "@/components/layout/TopBar";
import GlassmorphicContainer from "@/components/layout/GlassmorphicContainer";
import MagneticButton from "@/components/interactive/MagneticButton";

export default function SanctuaryPage() {
    return (
        <main className="relative min-h-screen w-full bg-[#0E0E0E] overflow-y-auto pb-20">
            <Space3DCanvas />

            <TopBar
                leftContent={
                    <div className="flex items-center gap-2">
                        <Shield size={18} />
                        <span className="uppercase tracking-widest font-bold text-sm">Privacy Sanctuary</span>
                    </div>
                }
            />

            <div className="container mx-auto px-4 pt-24 max-w-3xl">
                <div className="mb-12 text-center">
                    <h1 className="text-4xl font-display font-bold mb-4">Your Data, Your Universe</h1>
                    <p className="text-white/60">
                        This sanctuary is built on the principle of absolute privacy. No data leaves your device without your explicit command.
                        You are the sole architect of this reality.
                    </p>
                </div>

                <div className="space-y-6">
                    {/* Local Storage Indicator */}
                    <GlassmorphicContainer className="p-6 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-green-500/20 text-green-400 rounded-full">
                                <Database size={24} />
                            </div>
                            <div>
                                <h3 className="font-bold text-lg">Local Storage Active</h3>
                                <p className="text-sm text-white/50">All memories are encrypted and stored on this device.</p>
                            </div>
                        </div>
                        <div className="px-3 py-1 bg-green-500/10 text-green-400 text-xs font-bold rounded uppercase tracking-wider">
                            SECURE
                        </div>
                    </GlassmorphicContainer>

                    {/* Data Controls */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <GlassmorphicContainer className="p-6 space-y-4">
                            <div className="flex items-center gap-3 mb-2">
                                <Lock size={20} className="text-blue-400" />
                                <h3 className="font-bold">Encryption Key</h3>
                            </div>
                            <p className="text-sm text-white/50">
                                Manage your personal encryption key. Losing this key means losing access to your companion&apos;s memories forever.
                            </p>
                            <MagneticButton className="!w-full !py-3 !text-xs !bg-blue-600">
                                Backup Key
                            </MagneticButton>
                        </GlassmorphicContainer>

                        <GlassmorphicContainer className="p-6 space-y-4">
                            <div className="flex items-center gap-3 mb-2">
                                <Download size={20} className="text-purple-400" />
                                <h3 className="font-bold">Export Memories</h3>
                            </div>
                            <p className="text-sm text-white/50">
                                Download a JSON archive of your entire conversation history and personality configurations.
                            </p>
                            <MagneticButton className="!w-full !py-3 !text-xs !bg-purple-600">
                                Export Data
                            </MagneticButton>
                        </GlassmorphicContainer>
                    </div>

                    {/* Danger Zone */}
                    <GlassmorphicContainer className="p-8 border-red-900/30 bg-red-950/10 mt-12">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-red-500/10 text-red-500 rounded-full shrink-0">
                                <Eraser size={24} />
                            </div>
                            <div className="flex-1">
                                <h3 className="font-bold text-lg text-red-500 mb-2">The Big Bang (Reset)</h3>
                                <p className="text-sm text-white/60 mb-6">
                                    This action will permanently delete all memories, personality settings, and local data.
                                    The universe will collapse and be reborn anew. This cannot be undone.
                                </p>
                                <button className="px-6 py-3 border border-red-500 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-colors text-sm font-bold uppercase tracking-widest w-full md:w-auto">
                                    Initiate Reset
                                </button>
                            </div>
                        </div>
                    </GlassmorphicContainer>
                </div>
            </div>
        </main>
    );
}
