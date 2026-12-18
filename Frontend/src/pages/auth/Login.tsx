import { datosDelError, mensajeDelServidor } from "../../utils/Errores";
import { isEmail } from "../../utils/Validaciones";
import { Alert, Box, Button, CircularProgress, Collapse, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";
import PasswordField from "../../components/PasswordField";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import { login } from "../../actions/Auth.action";
import { useAuth } from "../../App.tsx";
import TwoFactor from "./TwoFactor";
import type { CodigoPendiente, SesionIniciada } from "../../models/Auth.model";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({ email: "", password: "" });
  const [alert, setAlert] = useState<{ severity: "error" | "warning" | "info" | "success"; message: string } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  // Correo y contraseña ya validados: falta el código para iniciar la sesión.
  const [pendiente, setPendiente] = useState<CodigoPendiente | null>(null);
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const { state } = useLocation();

  const set = (k: "email" | "password") => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
    setAlert(null);
  };
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const er = { email: "", password: "" };
    if (!isEmail(form.email)) er.email = "Ingresá un correo electrónico válido";
    if (!form.password) er.password = "Ingresá una contraseña";
    if (er.email || er.password) {
      setErrors(er);
      return;
    }

    setLoading(true);
    setTimeout(async () => {
      try {
        // El código solo se envía a cuentas aprobadas: pendientes, rechazadas y suspendidas llegan al catch con su mensaje.
        setPendiente(await login(form.email, form.password));
      } catch (error) {
        const datos = datosDelError(error);
        // Una solicitud pendiente no es un error: se espera la aprobación, así que se avisa en tono informativo.
        setAlert({
          severity: datos?.title === "ACCOUNT_PENDING" ? "info" : "error",
          message: mensajeDelServidor(error, "No se pudo iniciar sesión. Intentá de nuevo."),
        });
      } finally {
        setLoading(false);
      }
    }, 600);
  };

  // Pedir otro código es repetir el primer paso con las mismas credenciales.
  const reenviarCodigo = async () => setPendiente(await login(form.email, form.password));

  const completarIngreso = (res: SesionIniciada) => {
    signIn({ id: res.psicopedagogoId, name: res.psicopedagogoName, role: res.rol, token: res.token });
    navigate(state?.from ?? "/", { replace: true });
  };

  const volver = (mensaje?: string) => {
    setPendiente(null);
    setForm((f) => ({ ...f, password: "" }));
    if (mensaje) setAlert({ severity: "warning", message: mensaje });
  };

  if (pendiente) {
    return (
      <TwoFactor
        correo={form.email}
        pendiente={pendiente}
        onVerified={completarIngreso}
        onResend={reenviarCodigo}
        onCancel={volver}
      />
    );
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={handleSubmit}
      className="w-full max-w-[460px] mx-auto flex flex-col gap-4"
    >
      <Box className="flex flex-col gap-1 items-center mb-5">
        <Typography variant="h4" component="h1">
          Iniciar sesión
        </Typography>
        <Typography variant="body1" color="text.secondary" className="mt-1">
          Accedé a tu cuenta para continuar
        </Typography>
      </Box>

      <Collapse in={Boolean(alert)}>{alert && <Alert severity={alert.severity}>{alert.message}</Alert>}</Collapse>

      <TextField
        fullWidth
        autoFocus
        type="email"
        label="Correo electrónico"
        value={form.email}
        onChange={set("email")}
        error={Boolean(errors.email)}
        helperText={errors.email}
      />
      <PasswordField
        label="Contraseña"
        value={form.password}
        onChange={set("password")}
        error={Boolean(errors.password)}
        helperText={errors.password}
      />
      <Stack className="items-center gap-3 mt-2">
        <Button component={RouterLink} to="/recuperar" size="small" className="font-bold uppercase tracking-[0.3px]">
          ¿Olvidaste tu contraseña?
        </Button>
        <Button type="submit" variant="contained" disabled={loading} className="min-w-[140px]">
          {loading ? <CircularProgress size={22} color="inherit" /> : "Ingresar"}
        </Button>
      </Stack>
    </Box>
  );
}
