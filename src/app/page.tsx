import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Bug,
  Check,
  ChevronDown,
  Hammer,
  KeyRound,
  Menu,
  Rocket,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";
import { Logo } from "@/components/shell/sidebar";
import { BRAND } from "@/lib/brand";
import { NETWORKS } from "@/lib/gno/networks";

export const metadata: Metadata = {
  title: `${BRAND.product} · Build, test, inspect and deploy Gno realms`,
  description:
    "A browser workspace for Gno.land developers: a real gno toolchain, on-chain inspection, a transaction debugger, a security review aid and wallet-signed deployments to Gno.land mainnet and Onyx.",
};

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#workflow", label: "Workflow" },
  { href: "#networks", label: "Networks" },
  { href: "#principles", label: "Principles" },
  { href: "#faq", label: "FAQ" },
  { href: "/showcase", label: "Showcase" },
  { href: "/whitepaper", label: "Whitepaper" },
];

const LOOP = ["Write", "Validate", "Compile", "Test", "Security", "AI fix", "Retest", "Deploy", "Verify"];

/* ------------------------------------------------------------------ */
/* Decorations                                                          */
/* ------------------------------------------------------------------ */

function DotGrid({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={{
        backgroundImage: "radial-gradient(rgba(21,11,20,0.13) 1px, transparent 1px)",
        backgroundSize: "22px 22px",
        maskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, #000 30%, transparent 75%)",
        WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 30%, #000 30%, transparent 75%)",
      }}
    />
  );
}

/** Thin "circuit" traces in the hero corners. */
function Traces() {
  const stroke = "rgba(21,11,20,0.14)";
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1440 900">
      <g fill="none" stroke={stroke} strokeWidth="1">
        <path d="M0 210 H150 L190 250 H300" />
        <path d="M0 330 H90 L130 290 H220" />
        <path d="M60 560 V470 L100 430 H190" />
        <path d="M1440 180 H1300 L1260 220 H1150" />
        <path d="M1440 300 H1350 L1310 340 H1230" />
        <path d="M1380 600 V500 L1340 460 H1250" />
      </g>
      <g fill="#ffffff" stroke="rgba(21,11,20,0.3)" strokeWidth="1">
        <circle cx="300" cy="250" r="3.5" />
        <circle cx="220" cy="290" r="3.5" />
        <circle cx="190" cy="430" r="3.5" />
        <circle cx="1150" cy="220" r="3.5" />
        <circle cx="1230" cy="340" r="3.5" />
        <circle cx="1250" cy="460" r="3.5" />
      </g>
    </svg>
  );
}

/** The large glowing brown-black sphere the product shot rises out of. */
function Orb() {
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-[38%] -z-0 -translate-x-1/2">
      <div
        className="size-[900px] rounded-full sm:size-[1100px] lg:size-[1300px]"
        style={{
          background:
            "radial-gradient(circle at 50% 8%, #6b4d5f 0%, #3a2433 18%, #1e111b 38%, #150b14 60%)",
          boxShadow:
            "0 -40px 120px -10px rgba(21,11,20,0.35), 0 -8px 40px rgba(107,77,95,0.35), inset 0 30px 80px rgba(255,255,255,0.10)",
        }}
      />
      <div
        className="absolute inset-x-[18%] top-0 h-24 rounded-[50%] blur-2xl"
        style={{ background: "radial-gradient(ellipse at center, rgba(255,255,255,0.35), transparent 70%)" }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                               */
/* ------------------------------------------------------------------ */

function NavBar() {
  return (
    <header className="sticky top-4 z-50 px-4">
      <nav
        aria-label="Primary"
        className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 rounded-full border border-border bg-white/85 pl-3 pr-2 shadow-[0_8px_30px_rgba(21,11,20,0.06)] backdrop-blur"
      >
        <Link href="/" className="flex items-center gap-2">
          <Logo className="size-9" />
          <span className="text-[15px] font-bold tracking-tight">{BRAND.product}</span>
        </Link>
        <ul className="hidden items-center gap-7 text-[13.5px] font-medium text-muted md:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="transition-colors hover:text-fg">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-1.5">
          <Link
            href="/docs"
            className="hidden h-10 items-center rounded-full border border-border bg-white px-4 text-[13px] font-semibold text-fg transition-colors hover:bg-hover sm:inline-flex"
          >
            Docs
          </Link>
          <Link
            href="/overview"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white transition-colors hover:bg-ink-soft"
          >
            Open workspace
          </Link>
          <details className="group relative md:hidden">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-border bg-white [&::-webkit-details-marker]:hidden">
              <Menu className="size-4" />
              <span className="sr-only">Menu</span>
            </summary>
            <div className="absolute right-0 top-12 w-48 rounded-2xl border border-border bg-white p-2 shadow-lg">
              {NAV_LINKS.map((l) => (
                <a key={l.href} href={l.href} className="block rounded-lg px-3 py-2 text-sm text-fg hover:bg-hover">
                  {l.label}
                </a>
              ))}
              <Link href="/docs" className="block rounded-lg px-3 py-2 text-sm text-fg hover:bg-hover">
                Docs
              </Link>
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}

function Shot({ src, alt, className = "", preload }: { src: string; alt: string; className?: string; preload?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-border bg-white shadow-[0_30px_80px_-20px_rgba(21,11,20,0.35)] ${className}`}>
      <div className="flex h-8 items-center gap-1.5 border-b border-border bg-surface px-3">
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="size-2.5 rounded-full bg-border-strong" />
      </div>
      <Image src={src} alt={alt} width={2880} height={1800} sizes="(min-width: 1280px) 1150px, 95vw" preload={preload} className="block h-auto w-full" />
    </div>
  );
}

function SectionHeading({ eyebrow, title, children }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1 text-[12px] font-semibold uppercase tracking-wider text-muted">
        {eyebrow}
      </div>
      <h2 className="text-balance text-3xl font-extrabold tracking-tight text-fg sm:text-[42px] sm:leading-[1.1]">{title}</h2>
      {children && <p className="mt-4 text-pretty text-[16px] leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

const FEATURES = [
  {
    icon: Hammer,
    title: BRAND.forge,
    body: "A Monaco IDE with real gno validate, fmt, lint and test runs. Start from templates, keep projects in your browser, read exact compiler output.",
    href: "/forge",
  },
  {
    icon: ScanSearch,
    title: BRAND.lens, showcased: true,
    body: "Read any realm on Onyx, mainnet or a local node: source files, exported functions, Render output and live state queried over RPC.",
    href: "/lens",
  },
  {
    icon: Bug,
    title: "Transaction Debugger", showcased: true,
    body: "Paste a hash and see what really happened: status, gas, messages, events, the exact chain error and the failing Gno line.",
    href: "/debugger",
  },
  {
    icon: ShieldCheck,
    title: "Security review", showcased: true,
    body: "Gno-aware static rules plus optional AI review. Every finding points at a real line. A review aid, not a formal audit.",
    href: "/security",
  },
  {
    icon: Bot,
    title: "AI assistant",
    body: "Generate, explain, fix and write tests with Groq. Changes arrive as a diff you approve file by file. Nothing is overwritten silently.",
    href: "/forge",
  },
  {
    icon: Rocket,
    title: "Deployments",
    body: "Sign with Adena or copy a ready gnokey command. Path availability, fees and the resulting transaction are read from the chain.",
    href: "/deployments",
  },
];

const PRINCIPLES = [
  { icon: Check, title: "Nothing simulated", body: "Build results, test output, balances, heights and tx hashes all come from the toolchain or the chain. If something is unavailable, the UI says so." },
  { icon: KeyRound, title: "Keys stay in your wallet", body: `${BRAND.product} never asks for a private key or seed phrase. Every transaction is signed in Adena or in your own terminal.` },
  { icon: Sparkles, title: "AI proposes, you decide", body: "AI output is a reviewable diff. Paths are validated and only Gno package files are accepted. You choose what to apply." },
  { icon: ShieldCheck, title: "Honest about limits", body: "The security analyzer helps you find common mistakes. It does not replace an audit, and it never claims to." },
];

const FAQ = [
  {
    q: `Is ${BRAND.product} an official Gno.land product?`,
    a: `No. ${BRAND.disclaimer}`,
  },
  {
    q: "Does it run real gno commands?",
    a: "Yes. Builds and tests run the gno toolchain through a sandboxed exec adapter, either on the same machine or on a separate worker. When no toolchain is configured, those buttons explain why they are unavailable instead of pretending.",
  },
  {
    q: "Where can I deploy?",
    a: `To Gno.land ${NETWORKS.mainnet.name} (${NETWORKS.mainnet.chainId}), to ${NETWORKS.onyx.name} (${NETWORKS.onyx.chainId}) and to a local gnodev node. Mainnet spends real GNOT and has no faucet, so ${BRAND.product} asks for an extra confirmation there; test on Onyx first, where the same code runs.`,
  },
  {
    q: "Why does my package say it is inert?",
    a: "Mainnet and Onyx park newly added code until the approvals process enables it, usually within seconds. The deployment is real and recorded on chain; it simply cannot be called yet. The deploy dialog and GnoLens show this status.",
  },
  {
    q: "Do I need an AI key?",
    a: "Only for AI features. The server reads GROQ_API_KEY; it is never sent to the browser. Everything else works without it.",
  },
];

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-white text-fg">
      {/* Hero */}
      <section className="relative isolate overflow-hidden pb-10 pt-4">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#faf7f9_0%,#ffffff_55%)]" />
        <DotGrid className="-z-10" />
        <Traces />
        <NavBar />

        <div className="relative z-10 mx-auto max-w-5xl px-6 pt-20 text-center sm:pt-24">
          <div className="mx-auto mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-white py-1 pl-1 pr-3 text-[12.5px] font-medium text-muted shadow-sm">
            <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">{NETWORKS.mainnet.chainId}</span>
            Deploys to Gno.land mainnet and Onyx
          </div>
          <h1 className="text-balance text-[44px] font-extrabold leading-[1.02] tracking-[-0.035em] text-fg sm:text-[68px] lg:text-[84px]">
            Build, Test And Ship
            <br className="hidden sm:block" /> Gno Realms In
            <br className="hidden sm:block" /> One Workspace
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-pretty text-[17px] leading-relaxed text-muted sm:text-[18px]">
            {BRAND.product} runs the real gno toolchain, reads realms straight from the chain, debugs failed transactions and deploys
            through your own wallet. The AI proposes changes; you decide what lands.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/overview"
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-ink pl-6 pr-2 text-[15px] font-semibold text-white shadow-[0_10px_30px_-10px_rgba(21,11,20,0.6)] transition-colors hover:bg-ink-soft"
            >
              Open workspace
              <span className="flex size-8 items-center justify-center rounded-full bg-white text-ink transition-transform group-hover:translate-x-0.5">
                <ArrowRight className="size-4" />
              </span>
            </Link>
            <Link
              href="/docs"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-border-strong bg-white px-6 text-[15px] font-semibold text-fg transition-colors hover:bg-hover"
            >
              <BookOpen className="size-4" />
              Read the docs
            </Link>
          </div>
        </div>

        <div className="relative mt-20 px-4 sm:mt-24">
          <Orb />
          <div className="relative z-10 mx-auto max-w-[1150px]">
            <Shot src="/landing/workspace.jpg" alt={`${BRAND.forge} after a full loop run: tests fixed and rechecked`} preload />
          </div>
        </div>
      </section>

      {/* Loop band */}
      <section id="workflow" className="relative scroll-mt-24 bg-ink pb-24 pt-14 text-white">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid items-end gap-8 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-[12px] font-semibold uppercase tracking-wider text-white/60">
                <Workflow className="size-3.5" /> The loop
              </div>
              <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-[42px] sm:leading-[1.1]">One button, the whole development cycle.</h2>
            </div>
            <p className="text-pretty text-[16px] leading-relaxed text-white/65">
              Run loop validates, formats, compiles, tests and scans your package, then offers an AI fix for real failures and retests to show
              exactly what changed. When it is green, deploy and verify on chain. Every step reports what actually happened.
            </p>
          </div>
          <ol className="mt-12 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {LOOP.map((s, i) => (
              <li key={s} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3.5">
                <div className="text-[11px] font-medium text-white/40">{String(i + 1).padStart(2, "0")}</div>
                <div className="mt-1 text-[14px] font-semibold">{s}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="relative scroll-mt-24 py-24">
        <DotGrid className="opacity-60" />
        <div className="relative mx-auto max-w-6xl px-6">
          <SectionHeading eyebrow="Features" title="Everything between an idea and a live realm.">
            Six tools that share one project, one network selector and one source of truth: the chain.
          </SectionHeading>

          <div className="mt-14 grid gap-4 lg:grid-cols-2">
            <article className="overflow-hidden rounded-3xl border border-border bg-surface">
              <div className="p-7 pb-0">
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  <ScanSearch className="size-5" /> {BRAND.lens}
                </h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{FEATURES[1].body}</p>
              </div>
              <div className="mt-6 pl-7">
                <Image src="/landing/lens.jpg" alt={`${BRAND.lens} showing live realm state`} width={2880} height={1800} sizes="(min-width: 1024px) 560px, 95vw" className="block h-auto w-full rounded-tl-xl border-l border-t border-border" />
              </div>
            </article>
            <article className="overflow-hidden rounded-3xl border border-border bg-surface">
              <div className="p-7 pb-0">
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  <Bug className="size-5" /> Transaction Debugger
                </h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{FEATURES[2].body}</p>
              </div>
              <div className="mt-6 pl-7">
                <Image src="/landing/debugger.jpg" alt="Debugger showing a failed transaction and its failing line" width={2880} height={1800} sizes="(min-width: 1024px) 560px, 95vw" className="block h-auto w-full rounded-tl-xl border-l border-t border-border" />
              </div>
            </article>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {FEATURES.filter((f) => !f.showcased).map((f) => {
              const Icon = f.icon;
              return (
                <Link key={f.title} href={f.href} className="group rounded-3xl border border-border bg-white p-6 transition-shadow hover:shadow-[0_12px_40px_-12px_rgba(21,11,20,0.2)]">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-ink text-white">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-5 flex items-center gap-1.5 text-[16px] font-bold">
                    {f.title}
                    <ArrowRight className="size-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted">{f.body}</p>
                </Link>
              );
            })}
          </div>

          <article className="mt-4 grid items-center gap-8 overflow-hidden rounded-3xl bg-ink p-7 text-white lg:grid-cols-[0.8fr_1.2fr] lg:p-10">
            <div>
              <h3 className="flex items-center gap-2 text-xl font-bold">
                <ShieldCheck className="size-5" /> Security review that points at real lines
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-white/65">
                Gno-specific rules flag caller checks without an IsCurrent() guard, coins sent without authorization, unbounded user input,
                Render loops over whole collections and more. AI findings that reference a line that does not exist are thrown away.
              </p>
              <Link href="/security" className="mt-6 inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-[13.5px] font-semibold text-ink hover:bg-white/90">
                Try the analyzer <ArrowRight className="size-4" />
              </Link>
            </div>
            <Image src="/landing/security.jpg" alt="Security analyzer findings" width={2880} height={1800} sizes="(min-width: 1024px) 640px, 95vw" className="block h-auto w-full rounded-xl border border-white/10" />
          </article>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-border bg-surface py-24">
        <div className="mx-auto max-w-6xl px-6">
          <SectionHeading eyebrow="How it works" title="From template to live realm in four steps." />
          <div className="mt-14 grid gap-4 md:grid-cols-4">
            {[
              { t: "Start a project", b: "Pick a template (counter, escrow, guestbook, board, registry, token registry) or an empty package." },
              { t: "Run the loop", b: "Compile, test and scan with the real toolchain. Read exact errors and the failing test." },
              { t: "Review fixes", b: "Ask the AI for a fix, compare the diff, apply what you agree with and retest." },
              { t: "Deploy and inspect", b: "Sign with Adena or gnokey, then open the realm in GnoLens to confirm it is live." },
            ].map((s, i) => (
              <div key={s.t} className="rounded-3xl border border-border bg-white p-6">
                <div className="text-[44px] font-extrabold leading-none tracking-tight text-ink/10">{String(i + 1).padStart(2, "0")}</div>
                <h3 className="mt-4 text-[16px] font-bold">{s.t}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">{s.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Networks */}
      <section id="networks" className="scroll-mt-24 py-24">
        <div className="mx-auto max-w-6xl px-6">
          <SectionHeading eyebrow="Networks" title="Real endpoints, clearly labelled.">
            Each network uses its published endpoints. Mainnet asks for an extra confirmation before anything is signed.
          </SectionHeading>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {(["mainnet", "onyx", "local"] as const).map((id) => {
              const n = NETWORKS[id];
              return (
                <div key={id} className={`flex flex-col rounded-3xl border p-6 ${id === "mainnet" ? "border-ink bg-ink text-white" : "border-border bg-white"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-bold">{n.name}</h3>
                    <span className={`rounded-full px-2.5 py-0.5 font-mono text-[11.5px] ${id === "mainnet" ? "bg-white/10 text-white/80" : "bg-hover text-muted"}`}>{n.chainId}</span>
                  </div>
                  <p className={`mt-3 flex-1 text-[14px] leading-relaxed ${id === "mainnet" ? "text-white/65" : "text-muted"}`}>{n.description}</p>
                  <div className={`mt-5 flex flex-wrap gap-1.5 text-[12px] font-medium ${id === "mainnet" ? "text-white/80" : "text-fg"}`}>
                    {(n.readOnly ? ["Inspect", "Debug"] : ["Deploy", "Inspect", "Debug"]).map((c) => (
                      <span key={c} className={`rounded-full border px-2.5 py-1 ${id === "mainnet" ? "border-white/15" : "border-border"}`}>
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Principles */}
      <section id="principles" className="relative scroll-mt-24 overflow-hidden border-t border-border bg-surface py-24">
        <div className="mx-auto max-w-6xl px-6">
          <SectionHeading eyebrow="Principles" title="A developer tool you can trust with your wallet." />
          <div className="mt-14 grid gap-4 sm:grid-cols-2">
            {PRINCIPLES.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="flex gap-4 rounded-3xl border border-border bg-white p-6">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border-strong">
                    <Icon className="size-4.5" />
                  </div>
                  <div>
                    <h3 className="text-[16px] font-bold">{p.title}</h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{p.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 py-24">
        <div className="mx-auto max-w-3xl px-6">
          <SectionHeading eyebrow="FAQ" title="Questions, answered plainly." />
          <div className="mt-12 divide-y divide-border rounded-3xl border border-border bg-white">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15.5px] font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-ink px-6 py-20 text-center text-white">
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              backgroundImage: "radial-gradient(rgba(255,255,255,0.10) 1px, transparent 1px)",
              backgroundSize: "22px 22px",
              maskImage: "radial-gradient(ellipse 60% 70% at 50% 50%, #000 20%, transparent 75%)",
              WebkitMaskImage: "radial-gradient(ellipse 60% 70% at 50% 50%, #000 20%, transparent 75%)",
            }}
          />
          <div aria-hidden className="absolute -bottom-64 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(107,77,95,0.55),transparent_65%)]" />
          <div className="relative">
            <Logo className="mx-auto size-16" />
            <h2 className="mx-auto mt-6 max-w-2xl text-balance text-3xl font-extrabold tracking-tight sm:text-5xl sm:leading-[1.05]">Your next realm starts here.</h2>
            <p className="mx-auto mt-4 max-w-lg text-[16px] text-white/65">Open the workspace, pick a template and run the loop. No account needed; projects stay in your browser.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/forge" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink hover:bg-white/90">
                Start building <ArrowRight className="size-4" />
              </Link>
              <Link href="/docs" className="inline-flex h-12 items-center rounded-full border border-white/20 px-6 text-[15px] font-semibold text-white hover:bg-white/10">
                Documentation
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-10 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Logo className="size-7" />
          <span className="font-semibold text-fg">{BRAND.product}</span>
          <span className="text-subtle">· {BRAND.tagline}</span>
        </div>
        <div className="flex flex-col gap-1 sm:items-end">
          <Link href="/whitepaper" className="font-semibold text-fg hover:underline">Read the whitepaper</Link>
          <p className="text-subtle">{BRAND.disclaimer}</p>
        </div>
      </footer>
    </div>
  );
}
