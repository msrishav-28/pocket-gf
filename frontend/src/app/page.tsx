import Space3DCanvas from "@/components/3d/Space3DCanvas";

export default function Home() {
  return (
    <main className="relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-center">
      <Space3DCanvas />

      <div className="z-10 text-center flex flex-col items-center gap-6">
        <h1 className="text-[10vw] leading-[0.8] font-bold tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white to-white/50 animate-in fade-in zoom-in duration-1000">
          PROTOTYPE
        </h1>
        <p className="text-xl text-utility text-white/60 tracking-widest uppercase">
          Intimate Cosmos Interface
        </p>
      </div>
    </main>
  );
}
