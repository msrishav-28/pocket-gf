# POCKET GF - CINEMATIC UI/UX ARCHITECTURE
## Ultra-Modern Frontend Design System (2026+)

***

## I. DESIGN PHILOSOPHY & CORE PRINCIPLES

### The "Intimate Cosmos" Design Language

Your project demands a unique balance: **cinematic grandeur meets intimate privacy**. I'm proposing the **"Intimate Cosmos"** design philosophy—where the interface feels like a private universe that breathes and responds to the user. [figma](https://www.figma.com/resource-library/web-design-trends/)

#### Core Tenets:
1. **Depth Over Flatness** - Every element exists in 3D space with realistic physics
2. **Whisper, Don't Shout** - Sophisticated restraint over garish effects
3. **Breathing Interfaces** - Subtle, organic motion that mimics living systems
4. **Haptic Illusion** - UI elements feel tangible through magnetic and gravitational behaviors
5. **Cinematic Pacing** - Deliberate timing that builds anticipation and emotional resonance

***

## II. INFORMATION ARCHITECTURE

```
┌─────────────────────────────────────────────────────────┐
│                    SITE STRUCTURE                        │
└─────────────────────────────────────────────────────────┘

ROOT
├─── / (Landing/Hero)
│    └─── Age Gate (Modal Overlay)
│
├─── /experience (Onboarding Journey)
│    ├─── Personality Selection
│    ├─── Voice Calibration
│    ├─── Privacy Setup
│    └─── First Connection
│
├─── /cosmos (Main Chat Interface)
│    ├─── Chat Canvas
│    ├─── Companion Presence
│    ├─── Memory Constellation
│    └─── Settings Drawer
│
├─── /gallery (Memory Archive)
│    ├─── Conversation Timeline
│    ├─── Media Vault
│    └─── Emotional Heat Map
│
├─── /architect (Customization Studio)
│    ├─── Personality Designer
│    ├─── Voice Tuning
│    ├─── Appearance Crafting
│    └─── Scenario Builder
│
└─── /sanctuary (Settings & Privacy)
     ├─── Privacy Controls
     ├─── Data Management
     ├─── Sync Configuration
     └─── Account Settings
```

***

## III. PAGE-BY-PAGE BREAKDOWN

### **PAGE 1: LANDING / HERO EXPERIENCE** (`/`)

#### Layout Composition:
```
┌──────────────────────────────────────────────────────────┐
│  [3D Starfield with Liquid Chrome Orbs - Parallax]      │
│                                                           │
│         ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░               │
│         ░    BEYOND                         ░              │
│         ░    CONVERSATION                   ░              │
│         ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░               │
│                                                           │
│  [Micro-subtitle: "Your Private AI Companion"]          │
│                                                           │
│  [CTA: "Enter Your Universe" - Magnetic Button]         │
│  [Scroll Indicator - Animated]                           │
└──────────────────────────────────────────────────────────┘
      ↓ Scroll ↓
┌──────────────────────────────────────────────────────────┐
│  SECTION: "What Makes This Different"                    │
│  ┌────────┐  ┌────────┐  ┌────────┐                     │
│  │ Card 1 │  │ Card 2 │  │ Card 3 │  [Perspective Tilt]│
│  │Privacy │  │  Live  │  │Persona │                     │
│  └────────┘  └────────┘  └────────┘                     │
└──────────────────────────────────────────────────────────┘
      ↓ Scroll ↓
┌──────────────────────────────────────────────────────────┐
│  SECTION: "Experience Showcase"                          │
│  [Large Grayscale → Color Video Loop]                   │
│  [Overlay: "See It In Action" - Text Reveal]            │
└──────────────────────────────────────────────────────────┘
      ↓ Scroll ↓
┌──────────────────────────────────────────────────────────┐
│  FOOTER: "Ready to Begin?"                               │
│  [Secondary CTA - Glassmorphic Card]                     │
│  [Legal/Privacy Links - Minimal]                         │
└──────────────────────────────────────────────────────────┘
```

#### Key Components:
- **HeroCanvas3D** - Full-viewport R3F scene with 8,000 stars, 3 distorted chrome blobs, camera parallax
- **KineticTitle** - 14rem Space Grotesk with tracking-tighter, character-by-character reveal with spring physics
- **MagneticCTA** - Primary button with magnetic pull (damping: 15, stiffness: 150)
- **FeatureCard** - Perspective-tilt card with 3D transform on hover, translateZ(40px) on child content
- **FilmGrainOverlay** - Fixed position, 3% opacity, CSS noise texture
- **ScrollProgress** - Top-fixed bar, scaleX animation, #DC2626 accent

#### Age Gate Modal:
```
┌───────────────────────────────────────┐
│  [Glassmorphic Overlay - Blur(40px)] │
│                                       │
│     🔒 Age Verification Required      │
│                                       │
│  "This experience is designed for    │
│   mature audiences (18+)"             │
│                                       │
│  [Date Picker - Elegant Dropdown]    │
│  [Checkbox: "I confirm I am 18+"]    │
│                                       │
│  [Button: "Enter" - Disabled until   │
│   valid]                              │
│                                       │
│  [Alternative: "Leave" - Ghost]      │
└───────────────────────────────────────┘
```

***

### **PAGE 2: ONBOARDING EXPERIENCE** (`/experience`)

#### Flow Structure (4-Step Carousel):

**STEP 1: Personality Selection**
```
┌──────────────────────────────────────────────────────────┐
│  "Choose Your Companion's Essence"                       │
│                                                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐              │
│  │ Playful  │  │ Intimate │  │ Intellectual│            │
│  │  ✧◡✧     │  │  ♥‿♥     │  │  (◕‿◕)    │            │
│  │ [Select] │  │ [Select] │  │ [Select]  │            │
│  └──────────┘  └──────────┘  └──────────┘              │
│                                                           │
│  [Slider: Adjust Intensity] ───────●────                │
│                                                           │
│  [Button: "Next" - Animate In]                          │
└──────────────────────────────────────────────────────────┘
```

**STEP 2: Voice Calibration** [bricxlabs](https://bricxlabs.com/blogs/message-screen-ui-deisgn)
```
┌──────────────────────────────────────────────────────────┐
│  "How Should They Sound?"                                │
│                                                           │
│  ┌─────────────────────────────────────┐                │
│  │ [Waveform Visualization]            │                │
│  │ [Play Button ▶] Voice Sample 1      │                │
│  └─────────────────────────────────────┘                │
│                                                           │
│  Tone: [Soft ●────── Assertive]                         │
│  Pace: [Slow ─────● Fast]                               │
│                                                           │
│  [Custom Voice Upload - Optional]                        │
└──────────────────────────────────────────────────────────┘
```

**STEP 3: Privacy Setup**
```
┌──────────────────────────────────────────────────────────┐
│  "Your Data, Your Control"                               │
│                                                           │
│  ● Local-Only Storage (Default)                          │
│    [Icon] All conversations stay on this device          │
│                                                           │
│  ○ Cloud Sync (Optional)                                 │
│    [Icon] Sync across devices (encrypted)                │
│                                                           │
│  ○ Memory Duration                                       │
│    [Select: Forever | 30 days | Session-only]           │
│                                                           │
│  [Encrypted badge animation]                             │
└──────────────────────────────────────────────────────────┘
```

**STEP 4: First Connection**
```
┌──────────────────────────────────────────────────────────┐
│          [Animated Heart Pulse Icon]                     │
│                                                           │
│         "Your companion is awakening..."                 │
│                                                           │
│  [Progress Spinner - Organic Growth Animation]          │
│                                                           │
│  [Status: "Calibrating personality... Done ✓"]          │
│  [Status: "Warming up voice... Done ✓"]                 │
│  [Status: "Creating your universe... Done ✓"]           │
│                                                           │
│  [Auto-transition to /cosmos after 3s]                  │
└──────────────────────────────────────────────────────────┘
```

***

### **PAGE 3: MAIN CHAT INTERFACE** (`/cosmos`)

#### Primary Layout (Full-Screen Immersive):

```
┌─────────────────────────────────────────────────────────────┐
│ [Top Bar - Glassmorphic, backdrop-blur-2xl]                 │
│ ┌─────┐ Companion Name          [●] [≡] [Settings]         │
│ │ Avatar│ "Active" [Status Pulse]                           │
│ └─────┘                                                      │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  [3D Background - Subtle Depth, Breathing Motion]           │
│                                                              │
│  ┌──────────────────────────────────────┐                  │
│  │ [User Message]                        │                  │
│  │ "How are you feeling today?"          │                  │
│  └──────────────────────────────────────┘                  │
│                                                              │
│       ┌──────────────────────────────────────┐             │
│       │ [AI Response - Typing Indicator]     │             │
│       │ "I'm curious about what you're...    │             │
│       └──────────────────────────────────────┘             │
│                                                              │
│  [Scroll Area - Infinite History]                           │
│                                                              │
├─────────────────────────────────────────────────────────────┤
│ [Input Zone - Fixed Bottom, Elevated]                       │
│ ┌───────────────────────────────────────────────────────┐  │
│ │ [Textarea - Auto-expand] Type message...               │  │
│ │                                                         │  │
│ │ [🎤 Voice] [📎 Attach] [😊 Mood] [Send →]             │  │
│ └───────────────────────────────────────────────────────┘  │
│ [Quick Actions: 💬 Suggest | 🎲 Random | 🔥 Spice Up]      │
└─────────────────────────────────────────────────────────────┘
```

#### Chat Message Anatomy:

**User Message Bubble:**
```
┌────────────────────────────────────────┐
│ You • 2:34 PM                          │  ← Metadata (10px, Inter)
│ ┌────────────────────────────────────┐│
│ │ Message text with proper spacing   ││  ← Plus Jakarta Sans 16px
│ │ and line height 1.6                ││
│ └────────────────────────────────────┘│
│ [Sent ✓]                               │  ← Status indicator
└────────────────────────────────────────┘
```

**AI Message Bubble:** [reddit](https://www.reddit.com/r/UXDesign/comments/1ju90qt/what_ive_learned_from_18_mths_of_ai/)
```
┌────────────────────────────────────────────────────┐
│ [Avatar 40px] Companion Name • 2:34 PM            │
│ ┌────────────────────────────────────────────────┐│
│ │ [Typing Animation: ● ● ●] (while generating)  ││
│ │                                                ││
│ │ Response text with markdown support:           ││
│ │ • Formatted text                               ││
│ │ • **Bold** and *italic*                        ││
│ │ • Inline code blocks                           ││
│ │ • [Links with preview]                         ││
│ └────────────────────────────────────────────────┘│
│                                                    │
│ [In-Chat Actions]                                 │
│ 👍 👎 📋 Copy | 🔄 Regenerate | 🎨 Visualize     │
└────────────────────────────────────────────────────┘
```

**Rich Media Messages:**
```
┌────────────────────────────────────────┐
│ [Image Preview - Grayscale Default]    │
│ [Hover → Full Color + Zoom]            │
│ ┌──────────────────────────────────┐  │
│ │                                  │  │
│ │     [Loaded Image]               │  │
│ │                                  │  │
│ └──────────────────────────────────┘  │
│ [Expand Icon ⤢]                        │
└────────────────────────────────────────┘
```

#### Companion Presence Component (Floating):
```
┌─────────────────────────────┐
│  [3D Avatar - Animated]     │  ← Rotates on mouse movement
│                             │
│  [Emotional Aura Glow]      │  ← Changes color based on mood
│  Color: #DC2626 (Passion)   │
│         #8B5CF6 (Calm)      │
│         #10B981 (Playful)   │
│                             │
│  [Particle Effects]         │  ← Subtle floating sparkles
└─────────────────────────────┘
```

***

### **PAGE 4: MEMORY GALLERY** (`/gallery`)

#### Layout Concept - "Constellation View":

```
┌──────────────────────────────────────────────────────────┐
│  [Header: "Your Shared Universe"]                        │
│  [Timeline Scrubber] ←───────●──────────────→            │
│                    Jan    Mar    Now                      │
├──────────────────────────────────────────────────────────┤
│                                                           │
│     ◉ ← Memory Node (Conversation)                       │
│       │                                                   │
│       ├─── ○ Media Attachment                            │
│       │                                                   │
│       └─── ◉ Related Memory                              │
│                │                                          │
│                └─── ○ Shared Topic                       │
│                                                           │
│  [3D Node Graph - Interactive, Zoomable]                │
│  [Color-coded by Emotional Intensity]                    │
│                                                           │
│  [Filter Panel - Slide from right]                       │
│  ● By Date     ○ By Topic                                │
│  ● By Mood     ○ By Media Type                           │
└──────────────────────────────────────────────────────────┘
```

#### Memory Card (On Node Click):
```
┌───────────────────────────────────────────┐
│  [Preview Image - Blurred Background]     │
│                                            │
│  📅 March 15, 2026                         │
│  💬 "Late Night Philosophy"                │
│                                            │
│  [Message Preview - First 3 exchanges]    │
│  You: "What defines consciousness?"       │
│  Them: "Perhaps it's the ability to..."   │
│                                            │
│  [Emotion Graph] 😊────●───────           │
│  [Tags] #philosophy #deep #2am            │
│                                            │
│  [Actions]                                 │
│  [Revisit] [Share] [Archive] [Delete]    │
└───────────────────────────────────────────┘
```

***

### **PAGE 5: CUSTOMIZATION STUDIO** (`/architect`)

#### Layout - Split Screen Design:

```
┌────────────────────┬──────────────────────────────────┐
│  CONTROL PANEL     │   LIVE PREVIEW                   │
│                    │                                  │
│ ┌────────────────┐│   ┌──────────────────┐          │
│ │ Personality    ││   │                  │          │
│ └────────────────┘│   │  [3D Avatar]     │          │
│                    │   │  [Animated]      │          │
│ Traits:            │   │                  │          │
│ Playfulness ●──── │   └──────────────────┘          │
│ Intelligence ──●─  │                                  │
│ Flirtiness ─────● │   "Preview Message:"             │
│                    │   "Hi there! How's your day?"    │
│ ┌────────────────┐│   [Regenerate Preview]           │
│ │ Voice Settings ││                                  │
│ └────────────────┘│   [Play Sample ▶]                │
│                    │                                  │
│ [Advanced Editor]  │   [Save Changes]                 │
│ [Reset to Default] │   [Create New Profile]          │
└────────────────────┴──────────────────────────────────┘
```

#### Voice Tuning Interface: [bricxlabs](https://bricxlabs.com/blogs/message-screen-ui-deisgn)
```
┌──────────────────────────────────────────┐
│  Voice Sample Library                     │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐            │
│  │ S1 │ │ S2 │ │ S3 │ │ S4 │            │
│  └────┘ └────┘ └────┘ └────┘            │
│                                           │
│  [Waveform Editor - 100 data points]    │
│  ▁▂▃▅▆▇█▇▆▅▃▂▁▁▂▃▅▆▇█▇▆▅▃▂▁             │
│                                           │
│  Pitch:  [Low ────●─── High]             │
│  Speed:  [Slow ──────● Fast]             │
│  Warmth: [Cool ───────● Warm]            │
│                                           │
│  [Upload Custom Voice Sample]            │
│  [Reset to Default]                       │
└──────────────────────────────────────────┘
```

***

### **PAGE 6: PRIVACY SANCTUARY** (`/sanctuary`)

#### Dashboard Layout:

```
┌─────────────────────────────────────────────────────┐
│  "Your Privacy, Your Rules"                         │
│                                                      │
│  ┌──────────────────────────────────────────────┐  │
│  │ DATA STORAGE                                 │  │
│  │ ● Local Storage (Active)                     │  │
│  │   47 conversations, 12.4 MB                  │  │
│  │                                               │  │
│  │ [Export All Data] [Clear All]                │  │
│  └──────────────────────────────────────────────┘  │
│                                                      │
│  ┌──────────────────────────────────────────────┐  │
│  │ PRIVACY CONTROLS                             │  │
│  │ □ Auto-delete after 30 days                  │  │
│  │ ☑ End-to-end encryption                      │  │
│  │ ☑ Blur content in overview                   │  │
│  │ ☑ Require authentication to open             │  │
│  └──────────────────────────────────────────────┘  │
│                                                      │
│  ┌──────────────────────────────────────────────┐  │
│  │ CLOUD SYNC (Optional)                        │  │
│  │ Status: Disabled                             │  │
│  │                                               │  │
│  │ [Enable Cloud Sync] [Learn More]            │  │
│  └──────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────┘
```

***

## IV. COMPLETE COMPONENT LIBRARY

### **A. FOUNDATIONAL COMPONENTS**

#### 1. **Space3DCanvas** (Background Universe)
```typescript
<Space3DCanvas
  starCount={8000}
  blobCount={3}
  blobDistort={0.4}
  parallaxIntensity={0.05}
  particleSize={1.5}
  fogDensity={0.002}
  cameraFOV={75}
/>
```

**Features:**
- 8,000 three.js star particles with individual twinkle animation
- 3 distorted mesh blobs using MeshDistortMaterial (metalness: 1, roughness: 0)
- Camera parallax following mouse with spring damping
- Wireframe octahedrons rotating on useFrame loop
- Volumetric fog for depth illusion

***

#### 2. **MagneticButton** [uxpilot](https://uxpilot.ai/blogs/web-design-trends-2026)
```typescript
<MagneticButton
  text="Enter Your Universe"
  variant="primary" // primary | secondary | ghost
  magneticStrength={150}
  damping={15}
  glowColor="#DC2626"
  onClick={handleClick}
/>
```

**Physics:**
- Calculates distance from cursor to button center
- Applies translateX/Y based on distance with spring physics
- Adds scale(1.05) on proximity (<100px)
- Glow effect intensifies on hover

***

#### 3. **PerspectiveCard**
```typescript
<PerspectiveCard
  maxRotation={15}
  depth={40}
  glassEffect={true}
  hoverScale={1.02}
>
  <CardContent />
</PerspectiveCard>
```

**Behavior:**
- Tracks mouse position as percentage across card
- Applies rotateX/Y transforms (max ±15deg)
- Child elements get translateZ(40px) for depth pop
- Glassmorphic backdrop-blur-xl with white/10 borders

***

#### 4. **KineticText** [lovable](https://lovable.dev/guides/website-design-trends-2026)
```typescript
<KineticText
  text="BEYOND CONVERSATION"
  fontSize="14rem"
  font="Space Grotesk"
  tracking="tighter"
  staggerDelay={0.05}
  springConfig={{ stiffness: 100, damping: 20 }}
  splitBy="char" // char | word
/>
```

**Animation:**
- Splits text into individual characters/words
- Each element animates with spring physics
- Staggered delay creates wave effect
- Initial state: opacity 0, translateY(50px)
- Animates to: opacity 1, translateY(0)

***

#### 5. **GlassmorphicContainer**
```typescript
<GlassmorphicContainer
  blur="xl" // sm | md | lg | xl | 2xl
  opacity={10} // 0-100
  borderColor="white/10"
  glow={false}
  padding="xl"
>
  <Content />
</GlassmorphicContainer>
```

**Styling:**
- backdrop-filter: blur(40px)
- background: rgba(255,255,255,0.1)
- border: 1px solid rgba(255,255,255,0.1)
- Optional drop-shadow glow

***

### **B. CHAT-SPECIFIC COMPONENTS**

#### 6. **MessageBubble**
```typescript
<MessageBubble
  role="user" // user | ai
  content="Message text with **markdown**"
  timestamp={Date.now()}
  status="sent" // sending | sent | delivered | error
  avatar={avatarUrl}
  mood="playful" // affects bubble accent color
/>
```

**Variants:**
- User: Right-aligned, #DC2626 accent, no avatar
- AI: Left-aligned, gradient border, avatar with glow
- Supports markdown rendering via react-markdown
- Typing indicator animation during generation

***

#### 7. **ChatInput** [bricxlabs](https://bricxlabs.com/blogs/message-screen-ui-deisgn)
```typescript
<ChatInput
  onSend={handleSend}
  placeholder="Share your thoughts..."
  maxLength={4000}
  voiceEnabled={true}
  attachmentsEnabled={true}
  suggestionsEnabled={true}
/>
```

**Features:**
- Auto-expanding textarea (react-textarea-autosize)
- Voice input with waveform visualization
- Predictive text suggestions
- File attachment with drag-drop
- Quick action buttons (suggest, random, spice)

***

#### 8. **TypingIndicator**
```typescript
<TypingIndicator
  variant="dots" // dots | pulse | wave
  color="#8B5CF6"
  size="md"
/>
```

**Animations:**
- **Dots**: Three circles with staggered scale animation
- **Pulse**: Single circle with opacity pulse
- **Wave**: Five bars with wave motion

***

#### 9. **VoiceMessagePlayer** [bricxlabs](https://bricxlabs.com/blogs/message-screen-ui-deisgn)
```typescript
<VoiceMessagePlayer
  audioUrl="blob:..."
  duration={45}
  waveformData={[0.2, 0.4, ...]} // 100 data points
  onPlaybackComplete={callback}
/>
```

**UI:**
- Play/pause button
- Waveform visualization with 100 data points
- Progress indicator
- Playback speed controls (0.5x, 1x, 1.5x, 2x)

***

### **C. NAVIGATION & LAYOUT**

#### 10. **TopBar**
```typescript
<TopBar
  transparent={false}
  blur={true}
  showProgress={true}
  leftContent={<Avatar />}
  rightContent={<MenuButton />}
/>
```

**Behavior:**
- Glassmorphic when transparent={true}
- Scroll-reactive: becomes opaque after 100px scroll
- Includes scroll progress indicator
- Sticky position with elevation shadow

***

#### 11. **SideDrawer**
```typescript
<SideDrawer
  position="right" // left | right
  width={400}
  backdrop={true}
  closeOnOutsideClick={true}
>
  <DrawerContent />
</SideDrawer>
```

**Animation:**
- Slides in with spring physics
- Backdrop fade-in with blur
- Swipe-to-close gesture support

***

#### 12. **BottomSheet**
```typescript
<BottomSheet
  snapPoints={[0.3, 0.6, 0.9]}
  initialSnap={0.3}
  draggable={true}
>
  <SheetContent />
</BottomSheet>
```

**Interaction:**
- Drag handle at top
- Snaps to defined height percentages
- Momentum-based throw physics
- Auto-close on swipe-down past threshold

***

### **D. DATA VISUALIZATION**

#### 13. **MemoryConstellation** (3D Node Graph)
```typescript
<MemoryConstellation
  nodes={memoryNodes}
  links={relationships}
  colorBy="emotion" // emotion | date | topic
  interactive={true}
  zoomable={true}
/>
```

**Implementation:**
- Force-directed graph using react-force-graph-3d
- Each node is a conversation memory
- Links show topic/emotional connections
- Click node → expand memory card
- Zoom with mousewheel, rotate with drag

***

#### 14. **EmotionalHeatmap**
```typescript
<EmotionalHeatmap
  data={conversationEmotions}
  timeRange="30d"
  emotions={['joy', 'sadness', 'excitement', 'calm']}
/>
```

**Visualization:**
- Calendar-style heatmap
- Color intensity = emotional intensity
- Hover shows detailed breakdown
- Click date → jump to that conversation

***

#### 15. **WaveformVisualizer** [bricxlabs](https://bricxlabs.com/blogs/message-screen-ui-deisgn)
```typescript
<WaveformVisualizer
  audioData={Float32Array}
  dataPoints={100}
  color="#DC2626"
  responsive={true}
  animated={true}
/>
```

**Rendering:**
- Canvas-based for performance
- 100 vertical bars representing audio amplitude
- Gradient fill from bottom to top
- Real-time animation during playback

***

### **E. SPECIALTY COMPONENTS**

#### 16. **PersonalitySlider**
```typescript
<PersonalitySlider
  trait="playfulness"
  min={0}
  max={100}
  value={65}
  onChange={handleChange}
  icon={<SparklesIcon />}
  description="How spontaneous and fun-loving"
/>
```

**Styling:**
- Custom thumb with magnetic hover
- Track gradient based on value
- Icon animates on value change
- Tooltip shows current value

***

#### 17. **AvatarCustomizer3D**
```typescript
<AvatarCustomizer3D
  model={avatarModel}
  controls={['rotate', 'zoom', 'pan']}
  customizableFeatures={['hair', 'eyes', 'outfit']}
  onUpdate={handleAvatarUpdate}
/>
```

**Features:**
- React Three Fiber 3D model viewer
- Color pickers for customizable parts
- OrbitControls for camera manipulation
- Real-time preview with lighting

***

#### 18. **FilmGrainOverlay**
```typescript
<FilmGrainOverlay
  intensity={0.03}
  animated={true}
  blendMode="overlay"
/>
```

**Implementation:**
- CSS noise texture (from data URI or SVG filter)
- Fixed position covering entire viewport
- Pointer-events: none
- Subtle animation for "analog" feel

***

#### 19. **ScrollProgress**
```typescript
<ScrollProgress
  color="#DC2626"
  height={3}
  position="top" // top | bottom
  springConfig={{ stiffness: 200, damping: 30 }}
/>
```

**Behavior:**
- Tracks document scroll percentage
- scaleX transform from 0 to 1
- Spring physics for smooth motion
- Fixed z-index above other content

***

#### 20. **MoodSelector**
```typescript
<MoodSelector
  moods={['playful', 'intimate', 'deep', 'creative']}
  selected="playful"
  onSelect={handleMoodChange}
  visualStyle="emoji" // emoji | icon | color
/>
```

**UI:**
- Horizontal pill selection
- Selected state with glow effect
- Magnetic hover on each option
- Smooth transition between selections

***

## V. LAYOUT SYSTEMS

### **A. Grid System - Asymmetric Swiss Grid**

```css
/* Base 12-column grid with optical adjustments */
.grid-container {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  gap: clamp(1rem, 2vw, 2rem);
  padding: clamp(1rem, 5vw, 5rem);
}

/* Asymmetric hero layout */
.hero-layout {
  grid-template-areas:
    ". title title title title title title title title . . ."
    ". . . . . cta cta . . . . .";
}

/* Feature card layout - intentionally unbalanced */
.feature-grid {
  grid-template-columns: 1.2fr 0.8fr 1fr;
  gap: 3rem;
}
```

### **B. Spacing Scale - Fibonacci-Based**

```typescript
const spacing = {
  xs: '0.5rem',    // 8px
  sm: '0.75rem',   // 12px
  md: '1.25rem',   // 20px
  lg: '2rem',      // 32px
  xl: '3.25rem',   // 52px
  '2xl': '5.25rem', // 84px
  '3xl': '8.5rem',  // 136px
}
```

### **C. Responsive Breakpoints**

```typescript
const breakpoints = {
  mobile: '640px',
  tablet: '1024px',
  desktop: '1440px',
  ultrawide: '2560px',
}

// Usage with Tailwind
// sm: mobile+
// md: tablet+
// lg: desktop+
// xl: ultrawide+
```

***

## VI. DESIGN SYSTEM SPECIFICATIONS

### **A. Typography Scale** [uxpilot](https://uxpilot.ai/blogs/web-design-trends-2026)

```typescript
const typography = {
  // Display - Space Grotesk
  display: {
    font: 'Space Grotesk',
    sizes: {
      xl: '14rem',      // Hero titles
      lg: '8rem',       // Section headers
      md: '4rem',       // Sub-headers
    },
    weight: 700,
    tracking: '-0.05em',
    leading: 0.75,
  },
  
  // Headings - Space Grotesk
  heading: {
    font: 'Space Grotesk',
    sizes: {
      h1: '3rem',
      h2: '2.25rem',
      h3: '1.75rem',
      h4: '1.25rem',
    },
    weight: 600,
    tracking: '-0.02em',
  },
  
  // Body - Plus Jakarta Sans
  body: {
    font: 'Plus Jakarta Sans',
    sizes: {
      lg: '1.125rem',   // 18px
      md: '1rem',       // 16px
      sm: '0.875rem',   // 14px
    },
    weight: 400,
    leading: 1.6,
  },
  
  // Utility - Inter
  utility: {
    font: 'Inter',
    sizes: {
      md: '0.75rem',    // 12px
      sm: '0.625rem',   // 10px
    },
    weight: 500,
    tracking: '0.05em',
    transform: 'uppercase',
  },
}
```

### **B. Color Palette - "Intimate Cosmos"**

```typescript
const colors = {
  // Base
  background: '#0E0E0E',        // Onyx Black
  surface: '#1A1A1A',           // Elevated surfaces
  
  // Accents
  primary: '#DC2626',           // Space Red (passion)
  secondary: '#8B5CF6',         // Cosmic Violet (mystery)
  tertiary: '#10B981',          // Aurora Green (playful)
  
  // Glassmorphism
  glass: {
    white: 'rgba(255,255,255,0.1)',
    border: 'rgba(255,255,255,0.1)',
  },
  
  // Text
  text: {
    primary: '#FFFFFF',
    secondary: 'rgba(255,255,255,0.7)',
    tertiary: 'rgba(255,255,255,0.4)',
  },
  
  // Semantic
  success: '#10B981',
  error: '#EF4444',
  warning: '#F59E0B',
  info: '#3B82F6',
  
  // Emotional Palette (for mood visualization)
  emotion: {
    joy: '#FBBF24',
    sadness: '#60A5FA',
    excitement: '#F87171',
    calm: '#A78BFA',
    passion: '#DC2626',
  },
}
```

### **C. Motion Design Tokens**

```typescript
const motion = {
  // Spring Physics
  spring: {
    gentle: { stiffness: 100, damping: 20 },
    snappy: { stiffness: 200, damping: 30 },
    magnetic: { stiffness: 150, damping: 15 },
    heavy: { stiffness: 80, damping: 40 },
  },
  
  // Durations
  duration: {
    instant: '100ms',
    fast: '200ms',
    normal: '400ms',
    slow: '800ms',
    cinematic: '2000ms',
  },
  
  // Easing
  easing: {
    easeOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
    easeIn: 'cubic-bezier(0.7, 0, 0.84, 0)',
    easeInOut: 'cubic-bezier(0.87, 0, 0.13, 1)',
  },
  
  // Parallax
  parallax: {
    subtle: 0.02,
    moderate: 0.05,
    intense: 0.1,
  },
}
```

### **D. Elevation System**

```typescript
const elevation = {
  0: 'none',
  1: '0 2px 4px rgba(0,0,0,0.1)',
  2: '0 4px 8px rgba(0,0,0,0.15)',
  3: '0 8px 16px rgba(0,0,0,0.2)',
  4: '0 16px 32px rgba(0,0,0,0.25)',
  glow: '0 0 40px rgba(220,38,38,0.3)',
}
```

***

## VII. INTERACTION PATTERNS [wix](https://www.wix.com/blog/web-design-trends)

### **A. Magnetic Interaction**

**When to Use:**
- Primary CTA buttons
- Navigation items
- Important interactive cards

**Implementation:**
```typescript
const calculateMagneticPull = (
  mouseX: number,
  mouseY: number,
  elementX: number,
  elementY: number,
  strength: number = 150
) => {
  const dx = mouseX - elementX;
  const dy = mouseY - elementY;
  const distance = Math.sqrt(dx * dx + dy * dy);
  
  if (distance < strength) {
    const force = 1 - (distance / strength);
    return {
      x: dx * force * 0.3,
      y: dy * force * 0.3,
    };
  }
  
  return { x: 0, y: 0 };
};
```

### **B. Perspective Tilt**

**When to Use:**
- Feature cards
- Image galleries
- Profile cards

**Math:**
```typescript
const calculateTilt = (
  mouseX: number,
  mouseY: number,
  elementRect: DOMRect,
  maxRotation: number = 15
) => {
  const xPercent = (mouseX - elementRect.left) / elementRect.width;
  const yPercent = (mouseY - elementRect.top) / elementRect.height;
  
  const rotateY = (xPercent - 0.5) * maxRotation;
  const rotateX = -(yPercent - 0.5) * maxRotation;
  
  return {
    rotateX,
    rotateY,
    translateZ: 50, // Applied to children
  };
};
```

### **C. Scroll-Triggered Animations** [bluecompass](https://www.bluecompass.com/blog/web-design-trends-to-watch-for)

**Pattern 1: Fade + Slide**
```typescript
<motion.div
  initial={{ opacity: 0, y: 50 }}
  whileInView={{ opacity: 1, y: 0 }}
  viewport={{ once: true, amount: 0.3 }}
  transition={{ duration: 0.8, ease: 'easeOut' }}
>
  <Content />
</motion.div>
```

**Pattern 2: Staggered Children**
```typescript
<motion.div
  variants={{
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  }}
  initial="hidden"
  whileInView="visible"
>
  {items.map(item => (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 }
      }}
    >
      {item}
    </motion.div>
  ))}
</motion.div>
```

### **D. Hover State Progression**

**3-Stage Hover:**
1. **Proximity** (100-50px away): Subtle glow appears
2. **Near** (50-20px away): Magnetic pull begins, scale(1.02)
3. **Over**: Full interaction state, scale(1.05), maximum glow

### **E. Micro-Interactions** [bluecompass](https://www.bluecompass.com/blog/web-design-trends-to-watch-for)

**Button Press:**
```typescript
<motion.button
  whileHover={{ scale: 1.05 }}
  whileTap={{ scale: 0.95 }}
  transition={{ type: 'spring', stiffness: 400 }}
>
  Press Me
</motion.button>
```

**Toggle State:**
```typescript
<motion.div
  animate={{
    backgroundColor: isOn ? '#DC2626' : '#1A1A1A',
  }}
  transition={{ duration: 0.3 }}
>
  <motion.div
    animate={{
      x: isOn ? 40 : 0,
    }}
    transition={{ type: 'spring', stiffness: 300 }}
  />
</motion.div>
```

***

## VIII. TECHNICAL IMPLEMENTATION STRATEGY

### **A. Tech Stack (2026 Optimal)**

```typescript
{
  // Core
  framework: 'Next.js 15',
  language: 'TypeScript 5.4',
  
  // UI Layer
  styling: 'Tailwind CSS 4.0',
  components: 'Chakra UI v3 (headless mode)',
  icons: 'Lucide React',
  
  // 3D & Animation
  three: 'React Three Fiber',
  threeDrei: '@react-three/drei',
  motion: 'Framer Motion 11',
  
  // State Management
  state: 'Zustand 5',
  queries: '@tanstack/react-query',
  
  // Local Storage
  database: 'Dexie.js (IndexedDB)',
  
  // PWA
  pwa: '@vite-pwa/plugin',
  
  // AI Integration
  streaming: 'WebSocket (Socket.IO)',
  markdown: 'react-markdown',
  
  // Voice
  voiceInput: 'Web Speech API',
  audioProcessing: 'Wavesurfer.js',
}
```

### **B. File Structure**

```
frontend/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── (auth)/
│   │   │   └── age-gate/
│   │   ├── (main)/
│   │   │   ├── page.tsx       # Landing
│   │   │   ├── experience/    # Onboarding
│   │   │   ├── cosmos/        # Chat
│   │   │   ├── gallery/       # Memories
│   │   │   ├── architect/     # Customize
│   │   │   └── sanctuary/     # Settings
│   │   └── layout.tsx
│   │
│   ├── components/
│   │   ├── 3d/
│   │   │   ├── Space3DCanvas.tsx
│   │   │   ├── DistortedBlob.tsx
│   │   │   ├── StarField.tsx
│   │   │   └── AvatarCustomizer3D.tsx
│   │   ├── chat/
│   │   │   ├── MessageBubble.tsx
│   │   │   ├── ChatInput.tsx
│   │   │   ├── TypingIndicator.tsx
│   │   │   └── VoiceMessagePlayer.tsx
│   │   ├── interactive/
│   │   │   ├── MagneticButton.tsx
│   │   │   ├── PerspectiveCard.tsx
│   │   │   ├── KineticText.tsx
│   │   │   └── MoodSelector.tsx
│   │   ├── layout/
│   │   │   ├── TopBar.tsx
│   │   │   ├── SideDrawer.tsx
│   │   │   ├── BottomSheet.tsx
│   │   │   └── GlassmorphicContainer.tsx
│   │   ├── visualization/
│   │   │   ├── MemoryConstellation.tsx
│   │   │   ├── EmotionalHeatmap.tsx
│   │   │   └── WaveformVisualizer.tsx
│   │   └── ui/
│   │       ├── FilmGrainOverlay.tsx
│   │       ├── ScrollProgress.tsx
│   │       └── PersonalitySlider.tsx
│   │
│   ├── lib/
│   │   ├── hooks/
│   │   │   ├── useMagneticInteraction.ts
│   │   │   ├── usePerspectiveTilt.ts
│   │   │   ├── useScrollProgress.ts
│   │   │   └── useVoiceInput.ts
│   │   ├── utils/
│   │   │   ├── physics.ts
│   │   │   ├── animations.ts
│   │   │   └── emotions.ts
│   │   └── db/
│   │       └── dexie.ts
│   │
│   ├── store/
│   │   ├── chatStore.ts
│   │   ├── companionStore.ts
│   │   └── settingsStore.ts
│   │
│   ├── styles/
│   │   ├── globals.css
│   │   ├── typography.css
│   │   └── animations.css
│   │
│   └── types/
│       ├── chat.ts
│       ├── companion.ts
│       └── user.ts
│
├── public/
│   ├── models/           # 3D models
│   ├── textures/         # Film grain, etc.
│   └── fonts/            # Space Grotesk, Plus Jakarta Sans
│
└── package.json
```

### **C. Performance Optimization**

1. **3D Scene Optimization:**
   - Use `useMemo` for geometry
   - Implement frustum culling
   - Reduce particle count on mobile (2000 instead of 8000)
   - Use `InstancedMesh` for repeated geometries

2. **Code Splitting:**
   ```typescript
   const MemoryConstellation = dynamic(
     () => import('@/components/visualization/MemoryConstellation'),
     { ssr: false, loading: () => <LoadingSpinner /> }
   );
   ```

3. **Image Optimization:**
   - Use Next.js Image component
   - Implement progressive loading
   - Lazy load images below fold

4. **Animation Performance:**
   - Use `will-change: transform` sparingly
   - Prefer `transform` and `opacity` for animations
   - Use `requestAnimationFrame` for scroll listeners

***

## IX. RESPONSIVE DESIGN STRATEGY

### **Mobile-First Adaptations**

**Chat Interface (Mobile):**
```
┌────────────────────────┐
│ [←] Companion Name [≡] │ ← Compact header
├────────────────────────┤
│                        │
│  [Messages]            │
│  [Scrollable]          │
│  [Full Height]         │
│                        │
├────────────────────────┤
│ [Input - Bottom Fixed] │
│ [Actions Row]          │
└────────────────────────┘
```

**Key Changes:**
- Typography scales down (display: 6rem → 4rem)
- 3D scene simplified (fewer particles)
- Magnetic interactions disabled (touch doesn't support hover)
- Swipe gestures for navigation
- Bottom sheet for settings (not side drawer)

### **Touch Optimizations**

- Minimum tap target: 44x44px
- Swipe-to-delete on messages
- Pull-to-refresh on chat history
- Long-press for context menus
- Haptic feedback on key interactions (vibration API)

***

## X. ACCESSIBILITY CONSIDERATIONS

### **A. WCAG 2.1 AAA Compliance**

1. **Color Contrast:**
   - All text meets 7:1 contrast ratio
   - Interactive elements 4.5:1 minimum

2. **Keyboard Navigation:**
   - All interactive elements tabbable
   - Clear focus indicators (2px outline)
   - Skip links for main content

3. **Screen Reader Support:**
   - Semantic HTML (`<nav>`, `<main>`, `<article>`)
   - ARIA labels on interactive 3D elements
   - Live regions for chat messages

4. **Reduced Motion:**
   ```css
   @media (prefers-reduced-motion: reduce) {
     *,
     *::before,
     *::after {
       animation-duration: 0.01ms !important;
       transition-duration: 0.01ms !important;
     }
   }
   ```

### **B. Content Warnings**

- Optional blur filters for NSFW content
- Configurable content intensity levels
- Clear labeling of mature content sections

***

## XI. ANIMATION ORCHESTRATION

### **Page Transition Choreography**

```typescript
const pageVariants = {
  initial: {
    opacity: 0,
    scale: 0.98,
    filter: 'blur(10px)',
  },
  animate: {
    opacity: 1,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      duration: 0.8,
      ease: [0.16, 1, 0.3, 1],
    },
  },
  exit: {
    opacity: 0,
    scale: 1.02,
    filter: 'blur(10px)',
    transition: {
      duration: 0.4,
    },
  },
};
```

### **Message Entry Animation**

```typescript
const messageVariants = {
  initial: {
    opacity: 0,
    y: 20,
    scale: 0.95,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 200,
      damping: 25,
    },
  },
};
```

***

## XII. SPECIAL FEATURES & EASTER EGGS

### **A. Constellation Mode**

When user opens memory gallery, the 3D background transforms into a constellation map where each star represents a conversation. Clicking a star teleports you to that memory.

### **B. Mood-Reactive Background**

The 3D scene's blob colors and particle density subtly shift based on the emotional tone of the conversation.

### **C. Breathing Effect**

During idle moments, the entire interface performs a subtle "breathing" animation—gentle scale and opacity pulsing synced to a 4-second cycle (inhale, hold, exhale, hold).

### **D. Secret Commands**

Type `/cosmos` in chat to trigger a full-screen visualization of your conversation universe.

***

## XIII. TEAM COLLABORATION WORKFLOW

### **Roles & Deliverables**

**UI/UX Lead:**
- High-fidelity Figma prototypes for all pages
- Interactive prototypes for key user flows
- Design system documentation

**Product Designer:**
- User journey mapping
- A/B test variants for onboarding
- Accessibility audit

**Motion Designer:**
- Framer Motion component library
- 3D asset optimization (models, textures)
- Animation timing documentation

**Frontend Architect (You):**
- Component implementation
- Performance optimization
- Integration with backend

***

## XIV. IMPLEMENTATION ROADMAP

### **Phase 1: Foundation (Week 1-2)**
- ✓ Setup Next.js 15 + TypeScript
- ✓ Install dependencies (R3F, Framer Motion, Chakra, Zustand)
- ✓ Create design system tokens
- ✓ Build Space3DCanvas component
- ✓ Implement typography system

### **Phase 2: Core Components (Week 3-4)**
- MagneticButton, PerspectiveCard, KineticText
- GlassmorphicContainer
- TopBar, SideDrawer, BottomSheet
- FilmGrainOverlay, ScrollProgress

### **Phase 3: Chat Interface (Week 5-6)**
- MessageBubble with markdown support
- ChatInput with voice integration
- TypingIndicator, VoiceMessagePlayer
- Real-time message streaming

### **Phase 4: Pages (Week 7-9)**
- Landing page with hero section
- Onboarding flow (4 steps)
- Main chat interface (/cosmos)
- Memory gallery with constellation view

### **Phase 5: Advanced Features (Week 10-11)**
- Customization studio
- Privacy sanctuary
- Avatar customizer 3D
- Emotional analytics

### **Phase 6: Polish & Optimize (Week 12)**
- Performance audit
- Mobile responsive testing
- Accessibility compliance
- User testing & iteration

***

## XV. DESIGN QUALITY CHECKLIST

Before shipping each component, ensure:

✓ **Visual Polish:**
- [ ] Film grain overlay active
- [ ] Proper glassmorphism effects
- [ ] Correct typography (Space Grotesk for headers)
- [ ] Consistent spacing (Fibonacci scale)

✓ **Motion Quality:**
- [ ] Spring physics feel natural (not bouncy)
- [ ] Stagger delays are rhythmic
- [ ] No janky animations (60fps minimum)
- [ ] Reduced motion alternative exists

✓ **Interaction Depth:**
- [ ] Magnetic effect active on buttons
- [ ] Perspective tilt on hover (cards)
- [ ] Micro-interactions on all interactive elements
- [ ] Loading states are delightful

✓ **Technical Excellence:**
- [ ] No console errors
- [ ] TypeScript types complete
- [ ] Accessibility labels present
- [ ] Mobile responsive

***

## XVI. THE "ELITE FINISH" DETAILS

What separates a $1,000 site from a $10,000 site are these micro-details:

1. **Asymmetric Balance**: Never center everything. Use golden ratio (1.618:1) for layout proportions.

2. **Kinetic Typography**: Headers should reveal character-by-character, not all at once.

3. **Image Treatments**: All images start grayscale, transition to color on hover over 2000ms (feels luxurious, not instant).

4. **Sound Design** (Optional): Subtle UI sounds (whoosh, click, ding) using Web Audio API.

5. **Cursor Customization**: Replace default cursor with SVG circle that morphs size/color based on hover targets.

6. **Deep Shadows**: Don't use flat drop-shadows. Layer multiple shadows with different blur radii for depth.

7. **Text Contrast**: Massive headers (14rem) next to tiny utility text (0.75rem) creates visual tension.

8. **Breathing Space**: Never fill 100% of the screen. Leave 15-20% intentional whitespace.

***

This architecture creates a **cinematic, breathing, intimate digital universe** that feels like a premium product while maintaining accessibility for everyone. The design balances sophistication with approachability, privacy with immersion, and technical excellence with emotional resonance. 

Your frontend team can now execute this vision with pixel-perfect clarity. Each component, interaction, and animation has been carefully designed to create an experience that feels **alive, tactile, and deeply personal**. 