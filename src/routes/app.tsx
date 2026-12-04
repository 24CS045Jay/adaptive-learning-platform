import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Smartphone,
  Sparkles,
  Download,
  ArrowRight,
  CheckCircle2,
  Brain,
  ShieldCheck,
  Zap,
  Mic,
  Users,
  Compass,
  GraduationCap,
  Layers,
  ChevronRight,
  QrCode,
  Check,
  Star,
  ExternalLink,
} from "lucide-react";
import { Logo, EduSenseMark } from "@/components/brand";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "EduSense AI Mobile App · The Future of Learning in Your Pocket" },
      {
        name: "description",
        content:
          "Download the official EduSense AI mobile app for Android. Experience interactive roadmap concept maps, real-time voice barge-in AI tutor, and 1-on-1 faculty consultations on the go.",
      },
    ],
  }),
  component: MobileAppLandingPage,
});

const APP_FEATURES = [
  {
    icon: Compass,
    title: "Roadmap-Inspired Concept Maps",
    badge: "ADAPTIVE ROADMAP",
    color: "from-cyan-500 to-blue-600",
    textColor: "text-cyan-400",
    bgBorder: "border-cyan-500/30",
    desc: "Interactive knowledge graphs sequenced directly from your uploaded university syllabus with real-time mastery tracking and milestone unlock cues.",
  },
  {
    icon: Mic,
    title: "Voice Barge-In & AI Tutor",
    badge: "24/7 GROUNDED RAG",
    color: "from-violet-500 to-indigo-600",
    textColor: "text-violet-400",
    bgBorder: "border-violet-500/30",
    desc: "Ask complex doubts using natural voice. Interrupt your AI tutor mid-sentence (barge-in) and receive grounded textbook citations in English, Hindi, and Gujarati.",
  },
  {
    icon: Users,
    title: "1-on-1 Faculty Video Doubts",
    badge: "SEAMLESS SCHEDULING",
    color: "from-emerald-500 to-teal-600",
    textColor: "text-emerald-400",
    bgBorder: "border-emerald-500/30",
    desc: "Direct appointment booking with university professors. Generates real-time meeting rooms and synchronizes doubt notes with your academic profile.",
  },
  {
    icon: Brain,
    title: "Spaced Repetition & Practice Quizzes",
    badge: "COGNITIVE ACCELERATION",
    color: "from-amber-500 to-orange-600",
    textColor: "text-amber-400",
    bgBorder: "border-amber-500/30",
    desc: "AI identifies struggling topics and queues personalized mini-assessments to guarantee long-term retention before midterms and finals.",
  },
];

const ROLES = [
  {
    id: "student",
    name: "Students",
    tagline: "Academic Mastery on Demand",
    icon: GraduationCap,
    points: [
      "Dynamic topic progression graphs",
      "Grounded AI tutor with speech synthesis & citations",
      "One-tap faculty consultation requests",
      "Flashcard notebooks and offline study aids",
    ],
  },
  {
    id: "faculty",
    name: "Faculty",
    tagline: "Effortless Mentorship on the Go",
    icon: Users,
    points: [
      "Review student doubt consultation queues",
      "Instant video meeting link generation",
      "Curriculum document ingestion monitor",
      "Cohort learning velocity analytics",
    ],
  },
  {
    id: "admin",
    name: "Administrators",
    tagline: "Enterprise Institutional Telemetry",
    icon: ShieldCheck,
    points: [
      "Real-time institutional engagement metrics",
      "Document ingestion audit trails and verification",
      "User role governance and permission control",
      "Backend diagnostic health monitoring",
    ],
  },
];

export function MobileAppLandingPage() {
  const [activeTab, setActiveTab] = useState<"student" | "faculty" | "admin">("student");
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.origin + "/app");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-white selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* ───────── AMBIENT BACKGROUND GLOW ───────── */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -left-40 h-[600px] w-[600px] rounded-full bg-blue-600/15 blur-[140px]" />
        <div className="absolute top-1/3 -right-40 h-[550px] w-[550px] rounded-full bg-cyan-500/15 blur-[160px]" />
        <div className="absolute -bottom-40 left-1/4 h-[500px] w-[500px] rounded-full bg-purple-600/15 blur-[150px]" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
            backgroundSize: "32px 32px",
          }}
        />
      </div>

      {/* ───────── TOP NAVIGATION ───────── */}
      <header className="relative z-30 border-b border-white/10 bg-[#070B14]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3">
            <EduSenseMark size="sm" />
            <div className="flex flex-col">
              <span className="text-lg font-extrabold tracking-tight text-white flex items-center gap-1.5">
                EduSense <span className="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">AI</span>
              </span>
              <span className="text-[10px] font-semibold text-cyan-400 tracking-wider uppercase">Mobile Edition</span>
            </div>
          </Link>

          <div className="flex items-center gap-4">
            <Link
              to="/"
              className="text-sm font-medium text-slate-300 hover:text-white transition-colors hidden sm:inline-block"
            >
              Web Portal
            </Link>
            <Link
              to="/login"
              className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <a
              href="#download"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2 text-sm font-bold text-white shadow-lg shadow-cyan-500/20 transition-all hover:shadow-cyan-500/40 hover:scale-[1.02]"
            >
              <Download className="h-4 w-4" /> Download APK
            </a>
          </div>
        </div>
      </header>

      {/* ───────── HERO SECTION ───────── */}
      <section className="relative z-20 pt-16 pb-24 lg:pt-24 lg:pb-32">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Left Column: Cinematic Text & CTAs */}
            <div className="lg:col-span-7">
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-950/40 px-4 py-1.5 text-xs font-semibold text-cyan-300"
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                <span>OFFICIAL ADAPTIVE MOBILE APP · ANDROID v1.0</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="mt-6 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl"
              >
                Adaptive Learning.
                <br />
                <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
                  Right In Your Hands.
                </span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 }}
                className="mt-6 max-w-2xl text-lg text-slate-300 leading-relaxed font-normal"
              >
                Everything you love about EduSense AI — interactive roadmap concept maps, 
                instant AI tutor voice barge-in, live faculty consultations, and syllabus-grounded citations — 
                engineered for smartphones with zero setup required.
              </motion.p>

              {/* Action Buttons */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.3 }}
                className="mt-10 flex flex-wrap items-center gap-4"
              >
                <a
                  href="#download"
                  className="inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-blue-600 via-cyan-500 to-teal-400 p-[1.5px] shadow-xl shadow-cyan-500/25 transition-transform hover:scale-[1.03]"
                >
                  <div className="flex items-center gap-3 rounded-2xl bg-[#0B132B] px-7 py-4 text-base font-bold text-white hover:bg-transparent transition-colors">
                    <Download className="h-5 w-5 text-cyan-400" />
                    <span>Download Release APK (v1.0)</span>
                  </div>
                </a>

                <button
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-6 py-4 text-base font-semibold text-slate-200 transition-all hover:bg-white/10"
                >
                  {copied ? <Check className="h-5 w-5 text-emerald-400" /> : <QrCode className="h-5 w-5" />}
                  <span>{copied ? "Link Copied!" : "Share App Link"}</span>
                </button>
              </motion.div>

              {/* Proof Metric Chips */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.4 }}
                className="mt-12 grid grid-cols-3 gap-6 border-t border-white/10 pt-8"
              >
                <div>
                  <div className="text-2xl font-black text-cyan-400">100%</div>
                  <div className="text-xs text-slate-400 mt-1 font-medium">Syllabus-Grounded</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-blue-400">&lt; 1.2s</div>
                  <div className="text-xs text-slate-400 mt-1 font-medium">Voice Latency</div>
                </div>
                <div>
                  <div className="text-2xl font-black text-emerald-400">0-Config</div>
                  <div className="text-xs text-slate-400 mt-1 font-medium">Works Out of Box</div>
                </div>
              </motion.div>
            </div>

            {/* Right Column: High-End Cinematic Smartphone Mockup */}
            <div className="lg:col-span-5 flex justify-center">
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 30 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className="relative"
              >
                {/* Glow ring behind phone */}
                <div className="absolute -inset-4 rounded-[50px] bg-gradient-to-r from-cyan-500/30 to-blue-600/30 blur-2xl -z-10" />

                {/* Smartphone Chassis */}
                <div className="w-[300px] sm:w-[320px] rounded-[48px] border-[6px] border-slate-700/80 bg-[#0A0F1D] p-3 shadow-2xl shadow-cyan-900/40">
                  {/* Notch / Dynamic Island */}
                  <div className="mx-auto h-4 w-28 rounded-full bg-black mb-3 flex items-center justify-center">
                    <div className="h-2 w-2 rounded-full bg-cyan-500/60 ml-auto mr-3" />
                  </div>

                  {/* App Screen Simulation */}
                  <div className="overflow-hidden rounded-[36px] bg-[#070B14] border border-white/10 p-4 space-y-4">
                    {/* In-App Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-white/10">
                      <div className="flex items-center gap-2">
                        <EduSenseMark size="xs" />
                        <span className="text-xs font-bold text-white">EduSense AI</span>
                        <span className="rounded bg-cyan-950 px-1.5 py-0.5 text-[9px] font-bold text-cyan-400 border border-cyan-800">
                          Student
                        </span>
                      </div>
                      <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    </div>

                    {/* Simulated Greeting Card */}
                    <div className="rounded-2xl bg-gradient-to-br from-blue-900/60 to-cyan-950/60 p-3.5 border border-cyan-500/30">
                      <div className="text-[10px] font-semibold text-cyan-300 uppercase tracking-wider">
                        Welcome Back
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">
                        Manav Lakhani
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300">
                        <span>Current Mastery</span>
                        <span className="font-bold text-cyan-400">88%</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full w-[88%] rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" />
                      </div>
                    </div>

                    {/* Simulated Roadmap Concept Map Node */}
                    <div className="rounded-2xl bg-slate-900/80 p-3 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-200">Concept Map Graph</span>
                        <span className="text-[10px] text-emerald-400 font-semibold">Active Node</span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-xl bg-slate-800/60 p-2 border border-cyan-500/20">
                        <div className="h-7 w-7 rounded-lg bg-cyan-500/20 flex items-center justify-center text-cyan-400 font-black text-xs">
                          #3
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-white truncate">Process Synchronization</div>
                          <div className="text-[10px] text-slate-400">Operating Systems · Sem 5</div>
                        </div>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      </div>
                    </div>

                    {/* Simulated Floating AI Voice Action */}
                    <div className="rounded-2xl bg-gradient-to-r from-violet-900/40 to-blue-900/40 p-3 border border-violet-500/30 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-violet-600/30 flex items-center justify-center text-violet-400">
                          <Mic className="h-3.5 w-3.5" />
                        </div>
                        <div className="text-xs font-medium text-white">Ask AI Tutor (Voice)</div>
                      </div>
                      <span className="text-[10px] font-bold text-violet-400 bg-violet-950 px-2 py-0.5 rounded-full border border-violet-700">
                        LIVE
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── FEATURE GRID SECTION ───────── */}
      <section className="relative z-20 py-20 border-t border-white/10 bg-[#0B101E]">
        <div className="mx-auto max-w-7xl px-6">
          <div className="text-center max-w-3xl mx-auto">
            <span className="text-xs font-extrabold tracking-widest text-cyan-400 uppercase">
              Engineered For Academic Excellence
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl mt-3">
              Powerful Features. At Your Fingertips.
            </h2>
            <p className="mt-4 text-slate-400 text-sm sm:text-base">
              The mobile application brings the full intelligence of EduSense AI directly to Android devices with responsive touch mechanics, offline notes, and instant connectivity.
            </p>
          </div>

          <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {APP_FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={idx}
                  whileHover={{ y: -6 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    "rounded-2xl bg-slate-900/70 p-6 border transition-all duration-300",
                    feat.bgBorder,
                    "hover:bg-slate-900/90 hover:shadow-xl hover:shadow-cyan-950/40",
                  )}
                >
                  <div className={cn("inline-flex p-3 rounded-xl bg-white/5 border border-white/10", feat.textColor)}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className={cn("text-[10px] font-extrabold tracking-wider mt-5 uppercase", feat.textColor)}>
                    {feat.badge}
                  </div>
                  <h3 className="text-lg font-bold text-white mt-1.5">{feat.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed mt-2.5 font-normal">
                    {feat.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ───────── ROLE EXPLORER TABS ───────── */}
      <section className="relative z-20 py-20 border-t border-white/10">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-center">
            <span className="text-xs font-extrabold tracking-widest text-blue-400 uppercase">
              Unified Campus Ecosystem
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl mt-3">
              Tailored For Every Campus Role
            </h2>
          </div>

          {/* Role Tab Selector */}
          <div className="mt-10 flex justify-center">
            <div className="inline-flex rounded-2xl bg-slate-900/90 p-1.5 border border-white/15">
              {ROLES.map((role) => (
                <button
                  key={role.id}
                  onClick={() => setActiveTab(role.id as any)}
                  className={cn(
                    "flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold transition-all",
                    activeTab === role.id
                      ? "bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-md shadow-cyan-900/40"
                      : "text-slate-400 hover:text-white",
                  )}
                >
                  <role.icon className="h-4 w-4" />
                  <span>{role.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Active Role Content Card */}
          <div className="mt-8 rounded-3xl bg-slate-900/60 border border-white/15 p-8 backdrop-blur-sm">
            {ROLES.filter((r) => r.id === activeTab).map((r) => (
              <div key={r.id} className="grid items-center gap-8 md:grid-cols-2">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-cyan-400 uppercase tracking-wider">
                    <Sparkles className="h-3.5 w-3.5" /> {r.tagline}
                  </div>
                  <h3 className="text-2xl font-extrabold text-white mt-2">
                    EduSense AI for {r.name}
                  </h3>
                  <p className="mt-3 text-slate-300 text-sm leading-relaxed">
                    Designed to give {r.name.toLowerCase()} fast, intuitive access to academic tools directly from their handheld devices.
                  </p>
                  <div className="mt-6 space-y-3">
                    {r.points.map((pt, i) => (
                      <div key={i} className="flex items-start gap-3">
                        <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
                        <span className="text-xs text-slate-300 font-medium">{pt}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 flex flex-col justify-center items-center text-center">
                  <EduSenseMark size="lg" />
                  <div className="mt-4 text-sm font-bold text-white">Experience {r.name} Mode</div>
                  <div className="text-xs text-slate-400 mt-1 max-w-xs">
                    Sign in with your verified university credentials to access the dedicated {r.name} mobile portal.
                  </div>
                  <Link
                    to="/login"
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-cyan-500/20 px-5 py-2.5 text-xs font-bold text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 transition-colors"
                  >
                    <span>Launch {r.name} Portal</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── DOWNLOAD APK ACTION SECTION ───────── */}
      <section id="download" className="relative z-20 py-24 border-t border-white/10 bg-gradient-to-b from-[#070B14] to-[#0A1024]">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-950/40 px-4 py-1.5 text-xs font-bold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>VERIFIED PRODUCTION RELEASE</span>
          </div>

          <h2 className="mt-6 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Get the EduSense AI Android App
          </h2>

          <p className="mt-4 text-slate-300 max-w-xl mx-auto text-base">
            Pre-configured with always-working backend connectivity. Install directly on any Android smartphone running Android 8.0 or newer.
          </p>

          {/* Download Box */}
          <div className="mt-10 mx-auto max-w-md rounded-3xl bg-slate-900/90 border border-white/20 p-8 shadow-2xl shadow-cyan-950/50">
            <div className="flex items-center justify-between pb-6 border-b border-white/10">
              <div className="text-left">
                <div className="text-base font-bold text-white">EduSense AI Mobile</div>
                <div className="text-xs text-slate-400">Release Build · 24.8 MB</div>
              </div>
              <span className="rounded-full bg-cyan-950 px-3 py-1 text-xs font-extrabold text-cyan-400 border border-cyan-700">
                v1.0.0
              </span>
            </div>

            <div className="py-6 space-y-2.5 text-left text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-cyan-400" />
                <span>Zero backend configuration required</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-cyan-400" />
                <span>Pre-filled demo credentials for Student, Faculty & Admin</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-cyan-400" />
                <span>Live Supabase database & grounded RAG connection</span>
              </div>
            </div>

            {/* Direct Download Button */}
            <a
              href="/app-release.apk"
              download="EduSense_AI_v1.0_Release.apk"
              className="mt-4 flex items-center justify-center gap-3 w-full rounded-2xl bg-gradient-to-r from-blue-600 via-cyan-500 to-teal-400 py-4 text-base font-bold text-white shadow-lg shadow-cyan-500/30 transition-all hover:scale-[1.02] hover:shadow-cyan-500/50"
            >
              <Download className="h-5 w-5" />
              <span>Download APK (24.8 MB)</span>
            </a>

            <div className="mt-4 text-[11px] text-slate-500">
              Package: <code className="text-slate-400 font-mono">com.edusenseai.edusenseai</code>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── FOOTER ───────── */}
      <footer className="relative z-20 border-t border-white/10 py-10 bg-[#05080F]">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <EduSenseMark size="xs" />
            <span>EduSense AI Adaptive Learning Platform © {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/" className="hover:text-white transition-colors">Web Portal</Link>
            <Link to="/login" className="hover:text-white transition-colors">Sign In</Link>
            <a href="#download" className="hover:text-white transition-colors">Download App</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
