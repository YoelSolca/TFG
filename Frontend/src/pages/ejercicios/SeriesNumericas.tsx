import { useEffect, useRef, useState } from "react";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { mezclar } from "../../utils/Mezclar";
import { JuegoProps } from "./Tipos";

const MAXIMO = 50; // ningún número de la serie pasa de 50
const LARGO = 5; // cada serie tiene 5 números y uno está oculto
const CONSIGNA = "Mirá la serie y tocá el número que falta";

// De a cuánto sube o baja cada una de las 10 series, de más fácil a más difícil:
// primero de a 1, después saltadas hacia arriba y al final saltadas hacia abajo.
const SALTOS = [1, 1, 1, 2, 5, 10, -2, -5, -10, -2];

interface Serie {
  numeros: number[]; // la serie completa
  oculto: number; // posición del número que falta
  opciones: number[];
}

const entre = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

// El primer número (o el último, si la serie baja) de la que se arma el resto.
// Con saltos de 5 o de 10 es múltiplo del salto (5, 10, 15...), como en las tablas de contar.
function numeroBase(salto: number): number {
  const paso = Math.abs(salto);
  const tope = Math.min(MAXIMO - (LARGO - 1) * paso, paso < 5 ? 20 : MAXIMO);
  return paso < 5 ? entre(1, tope) : paso * entre(0, Math.floor(tope / paso));
}

// Las otras tres opciones son los números más cercanos al correcto que no se ven en la serie.
function armarOpciones(correcto: number, visibles: number[]): number[] {
  const cercanos: number[] = [];
  for (let d = 1; cercanos.length < 3 && d <= MAXIMO; d++) {
    for (const v of [correcto - d, correcto + d]) {
      if (v >= 0 && v <= MAXIMO && !visibles.includes(v)) cercanos.push(v);
    }
  }
  return mezclar([correcto, ...mezclar(cercanos).slice(0, 3)]);
}

function crearSerie(salto: number): Serie {
  const base = numeroBase(salto);
  const paso = Math.abs(salto);
  // Si la serie sube, empieza en la base; si baja, la base es el último número.
  const numeros = Array.from({ length: LARGO }, (_, i) =>
    salto > 0 ? base + paso * i : base + paso * (LARGO - 1 - i),
  );
  const oculto = entre(1, LARGO - 1); // nunca el primero, para tener desde dónde empezar a contar
  const visibles = numeros.filter((_, i) => i !== oculto);
  return { numeros, oculto, opciones: armarOpciones(numeros[oculto], visibles) };
}

// Una serie por cada salto de la lista, sin que se repita ninguna.
function crearSeries(): Serie[] {
  const vistas = new Set<string>();
  return SALTOS.map((salto) => {
    let serie = crearSerie(salto);
    for (let i = 0; i < 20 && vistas.has(serie.numeros.join()); i++) serie = crearSerie(salto);
    vistas.add(serie.numeros.join());
    return serie;
  });
}

const sacudir = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;

export default function SeriesNumericas({ onFinish }: JuegoProps) {
  const [series] = useState(crearSeries);
  const [indice, setIndice] = useState(0);
  const [apagadas, setApagadas] = useState<number[]>([]);
  const [correcta, setCorrecta] = useState<number | null>(null);
  const [terminado, setTerminado] = useState(false);

  // Lo que se guarda va en refs: los timers leen siempre el valor actual.
  const aciertos = useRef(0);
  const errores = useRef(0);
  const falloEnSerie = useRef(false);
  const inicio = useRef(Date.now());
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pendientes = timers;
    return () => pendientes.current.forEach(clearTimeout);
  }, []);

  const serie = series[indice];
  const respuesta = serie.numeros[serie.oculto];

  const elegir = (opcion: number) => {
    if (correcta !== null || terminado || apagadas.includes(opcion)) return;

    if (opcion !== respuesta) {
      errores.current += 1;
      falloEnSerie.current = true;
      setApagadas((actuales) => [...actuales, opcion]);
      return;
    }

    // Acierto: cuenta solo si se resolvió al primer intento.
    if (!falloEnSerie.current) aciertos.current += 1;
    setCorrecta(opcion);

    if (indice === series.length - 1) {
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
          falloEnSerie.current = false;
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
        Series numéricas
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
        className="items-center gap-8"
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
        {/* La serie: los números unidos por flechas; en el lugar del que falta hay un recuadro con "?". */}
        <Stack direction="row" useFlexGap className="items-center justify-center gap-2 md:gap-4 flex-wrap">
          {serie.numeros.map((n, i) => (
            <Stack key={i} direction="row" className="items-center gap-2 md:gap-4">
              {i > 0 && <Typography sx={{ fontSize: { xs: 28, md: 40 }, color: "text.secondary" }}>→</Typography>}
              {i === serie.oculto ? (
                <Box
                  sx={{
                    minWidth: { xs: 64, md: 96 },
                    py: 1,
                    textAlign: "center",
                    borderRadius: 3,
                    border: 4,
                    borderStyle: correcta !== null ? "solid" : "dashed",
                    borderColor: correcta !== null ? "success.main" : "primary.main",
                    color: correcta !== null ? "success.main" : "primary.main",
                    fontSize: { xs: 44, md: 64 },
                    fontWeight: 700,
                    lineHeight: 1.2,
                  }}
                >
                  {correcta !== null ? correcta : "?"}
                </Box>
              ) : (
                <Typography sx={{ fontSize: { xs: 44, md: 64 }, fontWeight: 700, lineHeight: 1.2 }}>{n}</Typography>
              )}
            </Stack>
          ))}
        </Stack>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
            gap: 2,
            width: "100%",
          }}
        >
          {serie.opciones.map((opcion) => {
            const apagada = apagadas.includes(opcion);
            const esCorrecta = correcta === opcion;
            return (
              <ButtonBase
                key={opcion}
                onClick={() => elegir(opcion)}
                disabled={apagada || correcta !== null}
                aria-label={`Número ${opcion}`}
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
