import { SignIn } from "@/components/sign-in";
import { ThemeSwitcher } from "@/components/theme-switcher";
import gradient from "./gradient.webp";

export default function Home() {
  return (
    <main className="bg-background text-foreground relative">
      <div className="absolute top-4 right-4 z-50">
        <ThemeSwitcher />
      </div>
      <SignIn heroImageSrc={gradient.src} />
    </main>
  );
}
