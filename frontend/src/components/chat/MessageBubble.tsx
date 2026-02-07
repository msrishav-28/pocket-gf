"use client";

import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MessageBubbleProps {
    content: string;
    sender: "user" | "ai";
    timestamp?: string;
}

export default function MessageBubble({ content, sender, timestamp }: MessageBubbleProps) {
    const isUser = sender === "user";

    return (
        <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className={`flex w-full ${isUser ? "justify-end" : "justify-start"} mb-4`}
        >
            <div
                className={`relative max-w-[80%] px-6 py-4 rounded-2xl ${isUser
                        ? "bg-red-600 text-white rounded-br-sm"
                        : "bg-white/10 backdrop-blur-md border border-white/5 text-gray-100 rounded-bl-sm"
                    }`}
            >
                <div className="prose prose-invert prose-sm max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                </div>

                {timestamp && (
                    <div className={`text-[10px] mt-2 opacity-50 ${isUser ? "text-right" : "text-left"}`}>
                        {timestamp}
                    </div>
                )}
            </div>
        </motion.div>
    );
}
