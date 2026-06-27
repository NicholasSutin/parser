import { SignIn } from "@/components/sign-in";
import { ThemeSwitcher } from "@/components/theme-switcher";
import HowItWorksContent, { steps } from "@/content/how-it-works.mdx";
import signinImg from "@/images/docs-on-gradient.png";

function HowItWorksSteps() {
  return (
    <div className="grid md:grid-cols-3 gap-6">
      {steps.map((item) => (
        <div key={item.step} className="border border-border p-8 md:p-10">
          <p className="text-5xl md:text-6xl font-heading font-bold text-primary/20 mb-6 leading-none">
            {item.step}
          </p>
          <h3 className="text-xl font-heading font-semibold mb-3">
            {item.title}
          </h3>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {item.description}
          </p>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <ThemeSwitcher />

      {/* Hero */}
      <section className="min-h-[90dvh] flex flex-col items-center justify-center px-6 relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.03] via-transparent to-background pointer-events-none" />
        <div className="absolute top-1/3 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/3 right-1/3 translate-x-1/2 translate-y-1/2 w-[400px] h-[400px] bg-primary/5 rounded-full blur-3xl" />

        <div className="max-w-3xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-2 border border-border bg-foreground/5 text-sm mb-8 tracking-tight">
            <span className="w-1.5 h-1.5 bg-primary" />
            AI-Powered Underwriting for SMB Lenders
          </div>
          <h1 className="text-5xl md:text-7xl font-heading font-bold tracking-tighter leading-[0.9] mb-6">
            How much funding can my business get?
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            Upload your business bank statements and let our AI underwriter analyze
            your financials in seconds. No paperwork, no waiting.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="#sign-in"
              className="inline-flex items-center justify-center px-8 py-4 bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
            >
              Get Your Funding Estimate
            </a>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center px-8 py-4 border border-border bg-foreground/5 hover:bg-foreground/10 font-medium transition-colors"
            >
              How It Works
            </a>
          </div>
        </div>

      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-24 md:py-32 px-6">
        <div className="max-w-5xl mx-auto">
          <HowItWorksContent
            components={{
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              HowItWorksSteps: HowItWorksSteps as any,
            }}
          />
        </div>
      </section>

      {/* Sign In */}
      <section id="sign-in">
        <main className="bg-background text-foreground relative overflow-x-hidden">
          <SignIn heroImageSrc={signinImg.src} />
        </main>
      </section>
    </>
  );
}
