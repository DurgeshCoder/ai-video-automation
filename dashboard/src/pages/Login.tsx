import { useCredential } from "../store/preferences";
import ThemeToggle from "../components/ThemeToggle";
import { useState } from "react";
import {
  Clapperboard,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { useStudio } from "../store/studio";
import { Input } from "../components/ui/input";
import { Button } from "../ui";
export default function Login() {
  const [token, setValue] = useState(""),
    [show, setShow] = useState(false),
    s = useStudio();
  const savedToken = useCredential((state) => Boolean(state.token));
  return (
    <div className="studio-login">
      <div className="login-theme-toggle">
        <ThemeToggle />
      </div>
      <section className="studio-login-story">
        <span className="studio-wordmark">
          <Clapperboard size={27} /> Video Studio
        </span>
        <div>
          <p className="eyebrow">YOUR IDEAS. YOUR VOICE.</p>
          <h1>
            Make your next
            <br />
            idea <em>unmissable.</em>
          </h1>
          <p>
            A creative workspace for educational videos. Shape your story, bring
            it to life, and keep every frame under your control.
          </p>
          <div className="login-steps">
            <span>01 / Story</span>
            <span>02 / Voice</span>
            <span>03 / Motion</span>
          </div>
        </div>
        <small>LEARN. CREATE. SHARE SOMETHING GOOD.</small>
      </section>
      <main>
        <div className="w-full max-w-sm">
          <span className="login-lock">
            <ShieldCheck size={23} />
          </span>
          <h2>Welcome to your studio</h2>
          <p className="text-zinc-500 mb-8">Sign in to keep creating.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void s.login(token).then(() => setValue(""));
            }}
            className="space-y-5"
          >
            <label className="field">
              <span>Workspace access token</span>
              <div className="relative">
                <Input
                  required
                  type={show ? "text" : "password"}
                  value={token}
                  onChange={(e) => setValue(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your operator token"
                  className="pr-10 h-11"
                />
                <button
                  type="button"
                  aria-label={show ? "Hide token" : "Show token"}
                  className="absolute right-3 top-3 text-zinc-400"
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
            {s.error && (
              <p role="alert" className="error-banner">
                {s.error}
              </p>
            )}
            <Button busy={s.loading} className="w-full h-11">
              Open workspace <ArrowRight size={16} />
            </Button>
            {savedToken && s.error && (
              <Button
                type="button"
                secondary
                busy={s.loading}
                onClick={() => void s.restore()}
              >
                Retry saved session
              </Button>
            )}
            <p className="text-xs leading-relaxed text-zinc-400">
              Use the API_TOKEN configured on your server. Your login is saved
              for this browser tab, including refreshes. Sign out to clear it.
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
