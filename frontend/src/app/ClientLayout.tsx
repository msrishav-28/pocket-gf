"use client";

import { usePathname } from "next/navigation";
import { SoundProvider } from "@/context/SoundContext";
import PageTransition from "@/components/layout/PageTransition";
import FilmGrainOverlay from "@/components/utility/FilmGrainOverlay";

export default function ClientLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isExperiencePage = pathname === "/experience";

    return (
        <SoundProvider>
            {!isExperiencePage && <FilmGrainOverlay opacity={0.03} />}
            <PageTransition>{children}</PageTransition>
        </SoundProvider>
    );
}
