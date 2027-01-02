import { useEffect, useRef, useState } from "react";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { JuegoProps } from "./Tipos";

const CONSIGNA = "Mirá el orden y repetilo tocando los botones";
// Cuántos botones tiene la secuencia de cada una de las 6 rondas: se va alargando.
const LARGOS = [2, 2, 3, 3, 4, 5];

// Tiempos de la demostración (en milisegundos).
const ESPERA_INICIAL = 900;
const LUZ_ENCENDIDA = 650;
const ENTRE_LUCES = 950; // desde que se enciende un botón hasta que se enciende el siguiente

// Cada botón tiene un color y una figura distintos, para que se distingan aunque se confundan los colores. Sin rojo.
interface Boton {
  color: string;
  figura: "circulo" | "cuadrado" | "triangulo" | "estrella";
}
const BOTONES: Boton[] = [
  { color: "#6fb34a", figura: "circulo" },
  { color: "#4aa3df", figura: "cuadrado" },
  { color: "#f4d03f", figura: "triangulo" },
  { color: "#9b6bc4", figura: "estrella" },
];

function Figura({ tipo }: { tipo: Boton["figura"] }) {
  const comun = { fill: "rgba(255,255,255,0.92)", stroke: "rgba(0,0,0,0.25)", strokeWidth: 3 };
  return (
    <Box component="svg" viewBox="0 0 100 100" sx={{ width: "45%", height: "45%" }}>
      {tipo === "circulo" && <circle cx="50" cy="50" r="40" {...comun} />}
      {tipo === "cuadrado" && <rect x="14" y="14" width="72" height="72" rx="6" {...comun} />}
      {tipo === "triangulo" && <polygon points="50,10 92,88 8,88" strokeLinejoin="round" {...comun} />}
      {tipo === "estrella" && (
        <polygon points="50,6 62,36 94,38 69,58 78,90 50,72 22,90 31,58 6,38 38,36" strokeLinejoin="round" {...comun} />
      )}
    </Box>
  );
}

// Una secuencia de botones al azar, sin repetir el mismo dos veces seguidas (si no, no se notaría que se apagó y prendió).
function crearSecuencia(largo: number): number[] {
  const secuencia: number[] = [];
  while (secuencia.length < largo) {
    const siguiente = Math.floor(Math.random() * BOTONES.length);
    if (siguiente !== secuencia[secuencia.length - 1]) secuencia.push(siguiente);
  }
  return secuencia;
}

// "mirando": el juego muestra la secuencia; "turno": la repite la persona; "bien": la repitió completa; "casi": se equivocó.
type Fase = "mirando" | "turno" | "bien" | "casi";

export default function RepetiLaSecuencia({ onFinish }: JuegoProps) {
  const [secuencias] = useState(() => LARGOS.map(crearSecuencia));
  const [ronda, setRonda] = useState(0);
  const [intento, setIntento] = useState(0); // sube cuando hay que volver a mostrar la misma secuencia
  const [fase, setFase] = useState<Fase>("mirando");
  const [luz, setLuz] = useState<number | null>(null); // botón encendido en este momento
  const [pos, setPos] = useState(0); // cuántos botones de la secuencia ya repitió bien
  const [terminado, setTerminado] = useState(false);

  // Lo que se guarda va en refs: los timers leen siempre el valor actual.
  const aciertos = useRef(0);
  const errores = useRef(0);
  const falloEnRonda = useRef(false);
  const tiempoMs = useRef(0); // solo cuenta el tiempo en que la persona juega, no el de la demostración
  const turnoDesde = useRef(0);
  const timers = useRef<number[]>([]);

  const secuencia = secuencias[ronda];

  useEffect(() => {
    const pendientes = timers;
    return () => pendientes.current.forEach(clearTimeout);
  }, []);

  // La demostración: se enciende cada botón de la secuencia, de a uno; al final es el turno de la persona.
  useEffect(() => {
    setFase("mirando");
    setPos(0);
    setLuz(null);
    const pasos: number[] = [];
    let momento = ESPERA_INICIAL;
    secuencia.forEach((boton) => {
      pasos.push(window.setTimeout(() => setLuz(boton), momento));
      pasos.push(window.setTimeout(() => setLuz(null), momento + LUZ_ENCENDIDA));
      momento += ENTRE_LUCES;
    });
    pasos.push(
      window.setTimeout(() => {
        turnoDesde.current = Date.now();
        setFase("turno");
      }, momento),
    );
    return () => pasos.forEach(clearTimeout);
  }, [ronda, intento, secuencia]);

  const cerrarTurno = () => {
    tiempoMs.current += Date.now() - turnoDesde.current;
  };

  const tocar = (boton: number) => {
    if (fase !== "turno") return;

    // El botón se enciende un instante al tocarlo.
    setLuz(boton);
    timers.current.push(window.setTimeout(() => setLuz(null), 250));

    if (boton !== secuencia[pos]) {
      cerrarTurno();
      errores.current += 1;
      falloEnRonda.current = true;
      setFase("casi");
      // Se vuelve a mostrar la misma secuencia: no se pierde nada ni se cambia por otra.
      timers.current.push(window.setTimeout(() => setIntento((n) => n + 1), 1300));
      return;
    }

    if (pos + 1 < secuencia.length) {
      setPos(pos + 1);
      return;
    }

    // La repitió completa. Cuenta como acierto solo si no se equivocó antes en esta ronda.
    cerrarTurno();
    if (!falloEnRonda.current) aciertos.current += 1;
    setPos(pos + 1);
    setFase("bien");

    if (ronda === secuencias.length - 1) {
      const final = {
        aciertos: aciertos.current,
        errores: errores.current,
        tiempoSegundos: Math.round(tiempoMs.current / 1000),
      };
      timers.current.push(
        window.setTimeout(() => {
          setTerminado(true);
          timers.current.push(window.setTimeout(() => onFinish(final), 1800));
        }, 1000),
      );
    } else {
      timers.current.push(
        window.setTimeout(() => {
          falloEnRonda.current = false;
          setRonda((r) => r + 1);
        }, 1200),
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
        Repetí la secuencia
      </Typography>
      <Typography variant="h6" color="text.secondary" className="text-center">
        {CONSIGNA}
      </Typography>

      <Box className="min-h-[36px] text-center">
        {fase === "mirando" && (
          <Typography variant="h5" color="text.secondary" className="font-bold">
            Mirá...
          </Typography>
        )}
        {fase === "turno" && (
          <Typography variant="h5" sx={{ color: "primary.main" }} className="font-bold">
            Ahora vos
          </Typography>
        )}
        {fase === "bien" && (
          <Typography variant="h5" sx={{ color: "success.main" }} className="font-bold">
            ¡Muy bien!
          </Typography>
        )}
        {fase === "casi" && (
          <Typography variant="h5" sx={{ color: "warning.dark" }} className="font-bold">
            ¡Casi! Mirá otra vez
          </Typography>
        )}
      </Box>

      <Box
        sx={{
          width: "100%",
          maxWidth: 560,
          alignSelf: "center",
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: { xs: 2, md: 3 },
          bgcolor: "background.paper",
          borderRadius: 4,
          boxShadow: 2,
          p: { xs: 2, md: 4 },
        }}
      >
        {BOTONES.map((b, i) => {
          const encendido = luz === i;
          return (
            <ButtonBase
              key={i}
              onClick={() => tocar(i)}
              disabled={fase !== "turno"}
              aria-label={`Botón ${b.figura} de color`}
              sx={{
                aspectRatio: "1.3",
                borderRadius: 4,
                bgcolor: b.color,
                // Apagados durante la demostración; en el turno de la persona se ven bien para que sepa que puede tocarlos.
                opacity: encendido ? 1 : fase === "turno" ? 0.9 : 0.55,
                transform: encendido ? "scale(1.06)" : "none",
                boxShadow: encendido ? `0 0 0 6px ${b.color}66, 0 0 28px 8px ${b.color}` : "none",
                transition: "opacity 0.15s, transform 0.15s, box-shadow 0.15s",
                "&.Mui-disabled": { pointerEvents: "none" },
              }}
            >
              <Figura tipo={b.figura} />
            </ButtonBase>
          );
        })}
      </Box>
    </Stack>
  );
}
