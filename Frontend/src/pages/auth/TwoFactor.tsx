import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import MarkEmailReadOutlinedIcon from "@mui/icons-material/MarkEmailReadOutlined";
import { Box, Button, CircularProgress, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { verificarCodigo } from "../../actions/Auth.action";
import OtpInput from "../../components/OtpInput";
import type { CodigoPendiente, SesionIniciada } from "../../models/Auth.model";
import { datosDelError, mensajeDelServidor } from "../../utils/Errores";
import { formatearTiempo } from "../../utils/Tiempo";

const LARGO_CODIGO = 6;

type TwoFactorProps = {
  correo: string;
  pendiente: CodigoPendiente;
  onVerified: (sesion: SesionIniciada) => void;
  // Vuelve a pedir el código; si falla lanza el error del servidor.
  onResend: () => Promise<void>;
  // Vuelve al primer paso, con un mensaje opcional (cuenta bloqueada, suspendida, etc.).
  onCancel: (mensaje?: string) => void;
};

// Segundo paso del ingreso: el código lo genera y valida el servidor y llega por correo.
export default function TwoFactor({ correo, pendiente, onVerified, onResend, onCancel }: TwoFactorProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const segundosHasta = (fecha: string) => Math.max(0, Math.ceil((new Date(fecha).getTime() - now) / 1000));
  const restante = segundosHasta(pendiente.codigoExpiraEn);
  const espera = segundosHasta(pendiente.reenvioDisponibleEn);
  const expired = restante === 0;
  const busy = checking || resending;

  // La cuenta bloqueada o que dejó de estar habilitada no se resuelve con otro código: se vuelve al primer paso.
  const manejarError = (e: unknown, porDefecto: string) => {
    const codigo = datosDelError(e)?.title;
    const mensaje = mensajeDelServidor(e, porDefecto);
    if (codigo?.startsWith("ACCOUNT_")) onCancel(mensaje);
    else setError(mensaje);
  };

  const verify = async (typed: string) => {
    if (typed.length !== LARGO_CODIGO || busy) return;
    setChecking(true);
    try {
      onVerified(await verificarCodigo(correo, typed));
    } catch (e) {
      setValue("");
      manejarError(e, "No se pudo verificar el código. Intentá de nuevo.");
    } finally {
      setChecking(false);
    }
  };

  const handleChange = (next: string) => {
    setValue(next);
    setError("");
    if (next.length === LARGO_CODIGO) verify(next);
  };

  const resend = async () => {
    setResending(true);
    setValue("");
    setError("");
    try {
      await onResend();
      setNow(Date.now());
    } catch (e) {
      manejarError(e, "No se pudo reenviar el código. Intentá de nuevo.");
    } finally {
      setResending(false);
    }
  };

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e: React.FormEvent) => {
        e.preventDefault();
        verify(value);
      }}
      className="w-full max-w-[460px] mx-auto flex flex-col gap-4"
    >
      <Box className="flex flex-col items-center text-center gap-2">
        <MarkEmailReadOutlinedIcon color="primary" sx={{ fontSize: 48 }} />
        <Typography variant="h4" component="h1">
          Verificá tu identidad
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Te enviamos un código de 6 dígitos a <strong>{pendiente.correoEnmascarado}</strong>. Ingresalo para completar
          el ingreso.
        </Typography>
      </Box>

      <OtpInput
        value={value}
        onChange={handleChange}
        length={LARGO_CODIGO}
        error={Boolean(error)}
        disabled={busy || expired}
        autoFocus
      />

      <Box className="min-h-[24px] text-center">
        {error ? (
          <Typography variant="body2" color="error" role="alert">
            {error}
          </Typography>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {expired ? "El código venció." : `El código vence en ${formatearTiempo(restante)}`}
          </Typography>
        )}
      </Box>

      <Stack className="items-center gap-2 mt-1">
        <Button
          type="submit"
          variant="contained"
          disabled={busy || expired || value.length !== LARGO_CODIGO}
          className="min-w-[140px]"
        >
          {checking ? <CircularProgress size={22} color="inherit" /> : "Verificar"}
        </Button>
        <Button
          size="small"
          onClick={resend}
          disabled={espera > 0 || busy}
          className="font-bold uppercase tracking-[0.3px]"
        >
          {espera > 0 ? `Reenviar código en ${formatearTiempo(espera)}` : "Reenviar código"}
        </Button>
        <Button size="small" color="inherit" startIcon={<ArrowBackIcon />} onClick={() => onCancel()} disabled={busy}>
          Volver
        </Button>
      </Stack>
    </Box>
  );
}
