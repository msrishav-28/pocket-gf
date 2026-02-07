"use client";

import { useRef, useState } from "react";
import TextareaAutosize from "react-textarea-autosize";
import { Mic, Send, Paperclip } from "lucide-react";
import MagneticButton from "../interactive/MagneticButton";

interface ChatInputProps {
    onSend: (message: string) => void;
    isLoading?: boolean;
}

export default function ChatInput({ onSend, isLoading }: ChatInputProps) {
    const [message, setMessage] = useState("");
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const handleSend = () => {
        if (message.trim() && !isLoading) {
            onSend(message);
            setMessage("");
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="relative w-full max-w-4xl mx-auto p-4">
            <div className="relative flex items-end gap-2 p-2 rounded-3xl bg-white/5 backdrop-blur-xl border border-white/10 shadow-2xl transition-all focus-within:bg-white/10 focus-within:border-white/20">

                {/* Attachment Button */}
                <button className="p-3 text-white/50 hover:text-white transition-colors rounded-full hover:bg-white/5">
                    <Paperclip size={20} />
                </button>

                <TextareaAutosize
                    ref={textareaRef}
                    minRows={1}
                    maxRows={6}
                    placeholder="Message Intimate Cosmos..."
                    className="flex-1 bg-transparent border-0 resize-none text-white placeholder-white/30 focus:ring-0 p-3 text-lg leading-relaxed max-h-[200px] overflow-y-auto scrollbar-hide"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={handleKeyDown}
                />

                {/* Voice Mode Toggle */}
                <button className="p-3 text-white/50 hover:text-red-400 transition-colors rounded-full hover:bg-white/5">
                    <Mic size={20} />
                </button>

                {/* Send Button */}
                <div className="p-1">
                    <MagneticButton
                        onClick={handleSend}
                        className="!p-3 !aspect-square !rounded-full bg-red-600 text-white flex items-center justify-center"
                        strength={50}
                    >
                        <Send size={20} className={isLoading ? "opacity-50" : ""} />
                    </MagneticButton>
                </div>
            </div>
        </div>
    );
}
