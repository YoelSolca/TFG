import { useEffect, useRef, useState } from "react";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { mezclar } from "../../utils/Mezclar";
import { JuegoProps } from "./Tipos";

const CUENTAS = 10;
const SUMAS_AL_PRINCIPIO = 3; // las primeras cuentas son todas sumas; después se mezclan con restas
const MAXIMO = 10; // ningún número ni resultado pasa de 10
const CONSIGNA = "Resolvé la cuenta y tocá el resultado";

interface Cuenta {
  a: number;
  b: number;
  operador: "+" | "-";
  resultado: number;
  opciones: number[];
}

const entre = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

// Las otras tres opciones son números cercanos al resultado (a lo sumo 3 de diferencia), para que haya que pensarlo.
function armarOpciones(resultado: number): number[] {
  const cercanos: number[] = [];
  for (let v = Math.max(0, resultado - 3); v <= Math.min(MAXIMO, resultado + 3); v++) {
    if (v !== resultado) cercanos.push(v);
  }
  return mezclar([resultado, ...mezclar(cercanos).slice(0, 3)]);
}

function crearCuenta(operador: "+" | "-"): Cuenta {
  let a: number, b: number, resultado: number;
  if (operador === "+") {
    a = entre(1, MAXIMO - 1);
    b = entre(1, MAXIMO - a);
    resultado = a + b;
  } else {
    a = entre(2, MAXIMO);
    b = entre(1, a - 1);
    resultado = a - b;
  }
  return { a, b, operador, resultado, opciones: armarOpciones(resultado) };
}

// 10 cuentas distintas: las primeras sumas y después una mezcla de sumas y restas.
function crearCuentas(): Cuenta[] {
  const operadores = [
    ...Array<"+">(SUMAS_AL_PRINCIPIO).fill("+"),
    ...mezclar<"+" | "-">(Array.from({ length: CUENTAS - SUMAS_AL_PRINCIPIO }, (_, i) => (i % 2 === 0 ? "-" : "+"))),
  ];
  const vistas = new Set<string>();
  return operadores.map((operador) => {
    let cuenta = crearCuenta(operador);
    for (let i = 0; i < 20 && vistas.has(`${cuenta.a}${operador}${cuenta.b}`); i++) cuenta = crearCuenta(operador);
    vistas.add(`${cuenta.a}${operador}${cuenta.b}`);
    return cuenta;
  });
}

const sacudir = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;

export default function SumasYRestas({ onFinish }: JuegoProps) {
  const [cuentas] = useState(crearCuentas);
  const [indice, setIndice] = useState(0);
  const [apagadas, setApagadas] = useState<number[]>([]);
  const [correcta, setCorrecta] = useState<number | null>(null);
  const [terminado, setTerminado] = useState(false);

  // Lo que se guarda va en refs: los timers leen siempre el valor actual.
  const aciertos = useRef(0);
  const errores = useRef(0);
  const falloEnCuenta = useRef(false);
  const inicio = useRef(Date.now());
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pendientes = timers;
    return () => pendientes.current.forEach(clearTimeout);
  }, []);

  const cuenta = cuentas[indice];

  const elegir = (opcion: number) => {
    if (correcta !== null || terminado || apagadas.includes(opcion)) return;

    if (opcion !== cuenta.resultado) {
      errores.current += 1;
      falloEnCuenta.current = true;
      setApagadas((actuales) => [...actuales, opcion]);
      return;
    }

    // Acierto: cuenta solo si se resolvió al primer intento.
    if (!falloEnCuenta.current) aciertos.current += 1;
    setCorrecta(opcion);

    if (indice === cuentas.length - 1) {
      const final = {
        aciertos: aciertos.current,
        errores: errores.current,
        tiempoSegundos: Math.round((Date.now() - inicio.current) / 1000), // termina con la última respuesta, no con la pantalla de cierre
      };
      timers.current.push(
        window.setTimeout(() => {
          setTerminado(true);
          timers.current.push(window.setTimeout(() => onFinish(final), 1800));
        }, 900),
      );
    } else {
      timers.current.push(
        window.setTimeout(() => {
          setApagadas([]);
          setCorrecta(null);
          falloEnCuenta.current = false;
          setIndice((i) => i + 1);
        }, 1000),
      );
    }
  };

  if (terminado) {
    return (
      <Stack className="items-center gap-4 py-16">
        <CheckCircleIcon sx={{ fontSize: 96, color: "success.main" }} />
        <Typography variant="h3" className="font-bold">
          ¡Terminaste!
        </Typography>
        <Typography variant="h6" color="text.secondary">
          Muy bien hecho
        </Typography>
      </Stack>
    );
  }

  return (
    <Stack className="gap-3 py-4">
      <Typography variant="h4" className="font-bold text-center">
        Sumas y restas
      </Typography>
      <Typography variant="h6" color="text.secondary" className="text-center">
        {CONSIGNA}
      </Typography>

      <Box className="min-h-[36px] text-center">
        {correcta !== null ? (
          <Typography variant="h5" sx={{ color: "success.main" }} className="font-bold">
            ¡Muy bien!
          </Typography>
        ) : (
          apagadas.length > 0 && (
            <Typography variant="h5" sx={{ color: "warning.dark" }} className="font-bold">
              ¡Casi! Probá con otra
            </Typography>
          )
        )}
      </Box>

      <Stack
        className="items-center gap-6"
        sx={{
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          bgcolor: "background.paper",
          borderRadius: 4,
          boxShadow: 2,
          p: { xs: 2, md: 4 },
        }}
      >
        <Typography sx={{ fontSize: { xs: 56, md: 80 }, fontWeight: 700, lineHeight: 1 }}>
          {cuenta.a} {cuenta.operador} {cuenta.b} = {correcta !== null ? correcta : "?"}
        </Typography>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
            gap: 2,
            width: "100%",
          }}
        >
          {cuenta.opciones.map((opcion) => {
            const apagada = apagadas.includes(opcion);
            const esCorrecta = correcta === opcion;
            return (
              <ButtonBase
                key={opcion}
                onClick={() => elegir(opcion)}
                disabled={apagada || correcta !== null}
                aria-label={`Resultado ${opcion}`}
                sx={{
                  height: 110,
                  borderRadius: 3,
                  border: 4,
                  borderColor: esCorrecta ? "success.main" : "primary.main",
                  bgcolor: esCorrecta ? "success.main" : "background.paper",
                  color: esCorrecta ? "common.white" : "primary.main",
                  fontSize: 48,
                  fontWeight: 700,
                  opacity: apagada ? 0.25 : 1,
                  transform: esCorrecta ? "scale(1.06)" : "none",
                  transition: "transform 0.2s, opacity 0.2s, background-color 0.2s",
                  animation: apagada ? `${sacudir} 0.35s` : "none",
                  "&:hover": { transform: apagada || correcta !== null ? undefined : "scale(1.04)" },
                  "&.Mui-disabled": { pointerEvents: "none" },
                }}
              >
                {opcion}
              </ButtonBase>
            );
          })}
        </Box>
      </Stack>
    </Stack>
  );
}
