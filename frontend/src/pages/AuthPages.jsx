import { SignIn, SignUp } from "@clerk/react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/StudentShell";

export function AuthBrandPanel() {
  return (
    <div
      className="hidden w-[46%] flex-col justify-between bg-gradient-to-br from-brand to-brand-ink p-10 text-white lg:flex"
      data-testid="auth-brand-panel"
    >
      <div className="[&_span]:text-white [&_a>span:first-child]:glass-strong [&_a>span:first-child]:text-brand">
        <Logo />
      </div>

      <div className="space-y-6">
        <div className="overflow-hidden rounded-2xl border border-white/15 bg-black/15 shadow-2xl">
          <img
            src="/images/hero-dosa.jpg"
            alt="Fresh masala dosa served with chutneys at SmartBite campus canteen"
            className="aspect-[16/10] w-full object-cover"
            data-testid="auth-hero-image"
          />
        </div>
        <div>
          <h2 className="text-3xl font-bold leading-tight tracking-tight">
            Campus food, without the queue.
          </h2>
          <p className="mt-2.5 max-w-md text-sm leading-relaxed text-white/85">
            Order between classes, pick a break-safe slot, and collect your meal with a digital pickup token.
          </p>
          <p
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 glass-strong/10 px-3 py-1 text-xs font-medium text-white/95"
            data-testid="auth-token-proof"
          >
            Token A-128 · Counter 03 · Ready in ~9 min
          </p>
        </div>
      </div>

      <p className="text-xs text-white/75">Campus Central Café · SmartBite Canteen Ordering</p>
    </div>
  );
}

const Frame = ({ children }) => (
  <div className="flex min-h-screen bg-background">
    <AuthBrandPanel />
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 lg:hidden"><Logo /></div>
      {children}
    </div>
  </div>
);

export const SignInPage = () => (
  <Frame>
    <p className="mb-4 text-sm text-muted-foreground">
      New here? <Link className="inline-flex items-center rounded-full bg-brand px-3 py-1.5 font-semibold text-white shadow-sm hover:underline" to="/sign-up">Create account</Link>
    </p>
    <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" transferable={false} />
  </Frame>
);

export const SignUpPage = () => (
  <Frame>
    <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
    <p className="mt-4 text-sm text-muted-foreground">
      Already have an account? <Link className="font-semibold text-brand hover:underline" to="/sign-in">Sign in</Link>
    </p>
  </Frame>
);
