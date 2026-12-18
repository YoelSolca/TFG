import { Box } from "@mui/material";
import { useRef } from "react";

type OtpInputProps = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  error?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
};

// Casillas para un código numérico (una por dígito). Permite pegar el código completo,
// borrar con retroceso y moverse con las flechas.
export default function OtpInput({
  value,
  onChange,
  length = 6,
  error = false,
  disabled = false,
  autoFocus = false,
}: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const handleChange = (i: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const typed = e.target.value.replace(/\D/g, "");
    if (!typed) return;
    // Si se escribe o pega más de un dígito, se reparten desde esta casilla.
    const next = digits.slice();
    typed.split("").forEach((d, k) => {
      if (i + k < length) next[i + k] = d;
    });
    onChange(next.join(""));
    focus(i + typed.length);
  };

  const handleKeyDown = (i: number) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const next = digits.slice();
      if (next[i]) next[i] = "";
      else if (i > 0) {
        next[i - 1] = "";
        focus(i - 1);
      }
      onChange(next.join(""));
    } else if (e.key === "ArrowLeft") focus(i - 1);
    else if (e.key === "ArrowRight") focus(i + 1);
  };

  return (
    <Box className="flex gap-2 justify-center" role="group" aria-label="Código de verificación">
      {digits.map((d, i) => (
        <Box
          key={i}
          component="input"
          ref={(el: HTMLInputElement | null) => {
            refs.current[i] = el;
          }}
          value={d}
          onChange={handleChange(i)}
          onKeyDown={handleKeyDown(i)}
          onFocus={(e: React.FocusEvent<HTMLInputElement>) => e.target.select()}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          autoFocus={autoFocus && i === 0}
          disabled={disabled}
          aria-label={`Dígito ${i + 1}`}
          maxLength={length}
          className="w-11 h-14 md:w-12 text-center text-2xl font-semibold rounded-lg outline-none transition-colors"
          sx={{
            border: "1.5px solid",
            borderColor: error ? "error.main" : d ? "primary.main" : "divider",
            bgcolor: "background.paper",
            color: "text.primary",
            "&:focus": {
              borderColor: error ? "error.main" : "primary.main",
              boxShadow: (t) => `0 0 0 3px ${error ? t.palette.error.main : t.palette.primary.main}33`,
            },
            "&:disabled": { opacity: 0.6 },
          }}
        />
      ))}
    </Box>
  );
}
