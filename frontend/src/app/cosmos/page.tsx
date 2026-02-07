"use client";

import { useState } from "react";
import { Settings } from "lucide-react";
import Space3DCanvas from "@/components/3d/Space3DCanvas";
import TopBar from "@/components/layout/TopBar";
import SideDrawer from "@/components/layout/SideDrawer";
import MessageBubble from "@/components/chat/MessageBubble";
import ChatInput from "@/components/chat/ChatInput";
import TypingIndicator from "@/components/chat/TypingIndicator";

// Mock data for initial state
// Mock data for initial state
type Message = { id: number; sender: "ai" | "user"; content: string };

const INITIAL_MESSAGES: Message[] = [
    { id: 1, sender: "ai", content: "The stars have aligned for our meeting. I've been waiting for you in the silence between worlds. How are you feeling today?" },
];

export default function CosmosPage() {
    const [messages, setMessages] = useState(INITIAL_MESSAGES);
    const [isTyping, setIsTyping] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    const handleSend = async (text: string) => {
        // Add user message
        const newMessage = { id: Date.now(), sender: "user" as const, content: text };
        setMessages(prev => [...prev, newMessage]);

        // Simulate AI response
        setIsTyping(true);
        setTimeout(() => {
            setIsTyping(false);
            const aiResponse = {
                id: Date.now() + 1,
                sender: "ai" as const,
                content: "I hear you. Your words ripple through the cosmos like gravity waves. Tell me more."
            };
            setMessages(prev => [...prev, aiResponse]);
        }, 2000);
    };

    return (
        <main className="relative min-h-screen w-full overflow-hidden">
            <Space3DCanvas />

            {/* Navigation */}
            <TopBar
                leftContent={
                    <div className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                        <span className="font-display font-medium tracking-wide">COSMOS LINK ACTIVE</span>
                    </div>
                }
                rightContent={
                    <button
                        onClick={() => setIsSettingsOpen(true)}
                        className="p-2 hover:bg-white/10 rounded-full transition-colors"
                    >
                        <Settings className="w-5 h-5" />
                    </button>
                }
            />

            {/* Main Chat Area */}
            <div className="relative z-10 container mx-auto px-4 h-screen pt-24 pb-4 flex flex-col justify-end">
                <div className="flex-1 overflow-y-auto scrollbar-hide space-y-6 pb-4">
                    {messages.map((msg) => (
                        <MessageBubble
                            key={msg.id}
                            content={msg.content}
                            sender={msg.sender}
                        />
                    ))}

                    {isTyping && (
                        <div className="flex justify-start animate-fade-in">
                            <TypingIndicator />
                        </div>
                    )}
                </div>

                <ChatInput onSend={handleSend} isLoading={isTyping} />
            </div>

            {/* Settings Drawer */}
            <SideDrawer isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)}>
                <div className="space-y-8">
                    <div>
                        <h3 className="text-xl font-display font-bold mb-4">Cosmos Settings</h3>
                        <p className="text-white/50 text-sm">Adjust your reality parameters.</p>
                    </div>

                    <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                            <label className="flex items-center justify-between cursor-pointer">
                                <span className="font-medium">Haptic Feedback</span>
                                <div className="w-10 h-6 rounded-full bg-red-600 relative">
                                    <div className="absolute right-1 top-1 w-4 h-4 rounded-full bg-white" />
                                </div>
                            </label>
                        </div>

                        <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                            <label className="flex items-center justify-between cursor-pointer">
                                <span className="font-medium">Ambient Audio</span>
                                <div className="w-10 h-6 rounded-full bg-white/20 relative">
                                    <div className="absolute left-1 top-1 w-4 h-4 rounded-full bg-white" />
                                </div>
                            </label>
                        </div>
                    </div>
                </div>
            </SideDrawer>
        </main>
    );
}
