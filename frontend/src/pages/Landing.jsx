import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Clock3, ScanLine, ShieldCheck, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/StudentShell";
import { DemoTag } from "@/components/common";

const FEATURES = [
  { icon: Clock3, title: "Know the wait before you walk", body: "Live crowd level and wait time per counter, with the source of every estimate shown." },
  { icon: Ticket, title: "Order ahead, skip the line", body: "Pick ASAP or a 15-minute slot between classes and get a digital pickup token." },
  { icon: ScanLine, title: "Built for the counter too", body: "Vendors accept, prepare, announce delays and verify tokens from one console." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" data-testid="landing-sign-in"><Link to="/sign-in">Sign in</Link></Button>
          <Button asChild className="bg-brand hover:bg-brand/90" data-testid="landing-sign-up"><Link to="/sign-up">Create account</Link></Button>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-12 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-16">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> Campus Central Café · Counter 03 is taking orders
          </p>
          <h1 className="text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Campus food, <span className="text-brand">without the queue.</span>
          </h1>
          <p className="mt-5 max-w-lg text-base text-muted-foreground sm:text-lg">
            SmartBite lets students order from canteen stalls, pick a pickup slot and collect with a token, while vendors run a calm, organised kitchen queue.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-12 bg-brand px-6 hover:bg-brand/90" data-testid="landing-get-started">
              <Link to="/sign-up">Get started <ArrowRight className="ml-1 h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6" data-testid="landing-have-account">
              <Link to="/sign-in">I already have an account</Link>
            </Button>
          </div>
          <div className="mt-6"><DemoTag>Payments, QR scanning and live alerts are demo simulations</DemoTag></div>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, delay: 0.1 }} className="relative">
          <img src="/images/hero-dosa.jpg" alt="Masala dosa served with chutneys" className="aspect-[4/3] w-full rounded-2xl object-cover" />
          <div
            className="absolute -bottom-6 left-4 right-4 rounded-xl border bg-white p-4 shadow-lg sm:left-8 sm:right-auto sm:w-96"
            data-testid="landing-pickup-card"
          >
            <p className="text-xs font-medium text-muted-foreground">Express campus pickup</p>
            <p className="font-token text-3xl font-bold tracking-tight text-foreground" data-testid="landing-pickup-title">
              SmartBite
            </p>
            <p className="mt-1 text-xs font-medium text-muted-foreground" data-testid="landing-token-proof">
              Token <span className="font-semibold text-foreground">A-128</span> · Counter 03 ·{" "}
              <span className="font-semibold text-ok-fg">Ready in ~9 min</span>
            </p>
          </div>
        </motion.div>
      </main>
      <section className="border-t bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div key={f.title} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
              <f.icon className="h-6 w-6 text-brand" aria-hidden />
              <h2 className="mt-3 text-base font-semibold md:text-lg">{f.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </motion.div>
          ))}
        </div>
        <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 pb-10 text-xs text-muted-foreground sm:px-6">
          <ShieldCheck className="h-4 w-4" aria-hidden /> Vendor access is granted by the canteen owner. New accounts start as students.
        </p>
      </section>
    </div>
  );
}
