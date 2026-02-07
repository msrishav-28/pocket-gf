# Pocket GF: Intimate Cosmos

![Next.js](https://img.shields.io/badge/next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Three.js](https://img.shields.io/badge/threejs-black?style=for-the-badge&logo=three.js&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer-Motion?style=for-the-badge&logo=framer&logoColor=blue)

A modular, privacy-first AI companion application featuring a cinematic "Intimate Cosmos" design system. Built for immersion, emotional connection, and absolute privacy.

## ✨ Features

- **Cinematic Experience**: Deep space aesthetics with 6,000+ interactive stars and liquid chrome physics.
- **Privacy-First Architecture**: Local-first data storage with optional encrypted cloud sync.
- **Emotional AI**:
    - **4-Step Onboarding**: Personality selection, voice calibration, and sanctuary setup.
    - **Voice Visualization**: Real-time waveform analysis with `Canvas` rendering.
    - **Personality Intensity**: Fine-tune your companion's demeanor with magnetic sliders.
- **Modern Tech Stack**: Built with Next.js 15 App Router, React 19, and TypeScript.

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

1.  Clone the repository:
    ```bash
    git clone https://github.com/msrishav-28/pocket-gf.git
    cd pocket-gf
    ```

2.  Install dependencies:
    ```bash
    cd frontend
    npm install
    ```

3.  Run the development server:
    ```bash
    npm run dev
    ```

4.  Open [http://localhost:3000](http://localhost:3000) to begin the journey.

## 🛠️ Technology Stack

- **Framework**: [Next.js 15](https://nextjs.org/)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS 4.0](https://tailwindcss.com/)
- **Animation**: [Framer Motion](https://www.framer.com/motion/)
- **3D Graphics**: [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) / [Drei](https://github.com/pmndrs/drei)
- **State Management**: React Hooks & Context API

## 📂 Project Structure

```
frontend/
├── src/
│   ├── app/              # Next.js App Router pages
│   ├── components/       # React components
│   │   ├── 3d/           # Three.js scenes (Space3DCanvas, StarField)
│   │   ├── chat/         # Chat interface & Visualizers
│   │   ├── interactive/  # KineticText, MagneticButton
│   │   └── layout/       # Page transitions & structural containers
│   └── lib/              # Utilities & Physics engines
```

## 🔒 Privacy

Your data belongs to you. Conversations are stored locally by default. Cloud sync is opt-in and zero-knowledge encrypted.

## 📄 License

This project is licensed under the MIT License.
