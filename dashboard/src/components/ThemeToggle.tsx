import { Moon, Sun } from "lucide-react";
import { useTheme } from "../store/preferences";
import { Button } from "../ui";
export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const label =
    theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <Button
      secondary
      size="icon"
      aria-label={label}
      title={label}
      onClick={toggle}
    >
      {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
    </Button>
  );
}
