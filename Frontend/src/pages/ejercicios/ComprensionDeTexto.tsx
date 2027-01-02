import { useEffect, useRef, useState } from "react";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { mezclar } from "../../utils/Mezclar";
import { JuegoProps } from "./Tipos";

const CONSIGNA = "Leé el texto y tocá la respuesta correcta";

interface Lectura {
  texto: string;
  pregunta: string;
  correcta: string;
  otras: [string, string];
}

// Van de lo más directo (un dato que está escrito) a lo que pide pensar un poco más. Se muestran en este orden.
const LECTURAS: Lectura[] = [
  {
    texto: "Ana tiene un perro. Se llama Luna. Todas las tardes salen a pasear al parque.",
    pregunta: "¿Cómo se llama el perro?",
    correcta: "Luna",
    otras: ["Ana", "Parque"],
  },
  {
    texto: "Mica fue a la panadería. Compró pan y medialunas para el desayuno.",
    pregunta: "¿Qué compró Mica?",
    correcta: "Pan y medialunas",
    otras: ["Leche y queso", "Frutas"],
  },
  {
    texto: "Martín tiene una bicicleta roja. El sábado fue con su papá a la plaza y se cayó, pero no se lastimó.",
    pregunta: "¿De qué color es la bicicleta de Martín?",
    correcta: "Roja",
    otras: ["Azul", "Verde"],
  },
  {
    texto: "Los pájaros hacen nidos en los árboles. Ahí ponen sus huevos y cuidan a sus pichones.",
    pregunta: "¿Dónde hacen sus nidos los pájaros?",
    correcta: "En los árboles",
    otras: ["En el agua", "Bajo la tierra"],
  },
  {
    texto: "Hoy llueve mucho. Tomás se pone el piloto y agarra el paraguas.",
    pregunta: "¿Por qué se pone el piloto?",
    correcta: "Porque llueve",
    otras: ["Porque hace calor", "Porque tiene sueño"],
  },
  {
    texto: "El gato duerme sobre el sillón. Cuando escucha un ruido, se despierta y salta.",
    pregunta: "¿Qué hace el gato cuando escucha un ruido?",
    correcta: "Se despierta",
    otras: ["Se va a nadar", "Se pone a cantar"],
  },
];

const sacudir = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;

export default function ComprensionDeTexto({ onFinish }: JuegoProps) {
  // Las opciones de cada pregunta se mezclan una sola vez, al empezar.
  const [lecturas] = useState(() => LECTURAS.map((l) => ({ ...l, opciones: mezclar([l.correcta, ...l.otras]) })));
  const [indice, setIndice] = useState(0);
  const [apagadas, setApagadas] = useState<string[]>([]);
  const [correcta, setCorrecta] = useState<string | null>(null);
  const [terminado, setTerminado] = useState(false);

  // Lo que se guarda va en refs: los timers leen siempre el valor actual.
  const aciertos = useRef(0);
  const errores = useRef(0);
  const falloEnLectura = useRef(false);
  const inicio = useRef(Date.now());
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pendientes = timers;
    return () => pendientes.current.forEach(clearTimeout);
  }, []);

  const lectura = lecturas[indice];

  const elegir = (opcion: string) => {
    if (correcta !== null || terminado || apagadas.includes(opcion)) return;

    if (opcion !== lectura.correcta) {
      errores.current += 1;
      falloEnLectura.current = true;
      setApagadas((actuales) => [...actuales, opcion]);
      return;
    }

    // Acierto: cuenta solo si se resolvió al primer intento.
    if (!falloEnLectura.current) aciertos.current += 1;
    setCorrecta(opcion);

    if (indice === lecturas.length - 1) {
      const final = {
        aciertos: aciertos.current,
        errores: errores.current,
        tiempoSegundos: Math.round((Date.now() - inicio.current) / 1000), // termina con la última respuesta, no con la pantalla de cierre
      };
      timers.current.push(
        window.setTimeout(() => {
          setTerminado(true);
          timers.current.push(window.setTimeout(() => onFinish(final), 1800));
        }, 1100),
      );
    } else {
      timers.current.push(
        window.setTimeout(() => {
          setApagadas([]);
          setCorrecta(null);
          falloEnLectura.current = false;
          setIndice((i) => i + 1);
        }, 1300),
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
        Comprensión de texto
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
        className="gap-6"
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
        {/* El texto queda a la vista mientras se responde: se mide comprensión, no memoria. */}
        <Typography
          sx={{
            fontSize: { xs: 24, md: 30 },
            lineHeight: 1.6,
            bgcolor: "action.hover",
            borderRadius: 3,
            p: { xs: 2, md: 3 },
          }}
        >
          {lectura.texto}
        </Typography>

        <Typography sx={{ fontSize: { xs: 26, md: 32 }, fontWeight: 700 }}>{lectura.pregunta}</Typography>

        <Stack className="gap-3">
          {lectura.opciones.map((opcion) => {
            const apagada = apagadas.includes(opcion);
            const esCorrecta = correcta === opcion;
            return (
              <ButtonBase
                key={opcion}
                onClick={() => elegir(opcion)}
                disabled={apagada || correcta !== null}
                sx={{
                  minHeight: 80,
                  px: 3,
                  py: 1,
                  borderRadius: 3,
                  border: 4,
                  borderColor: esCorrecta ? "success.main" : "primary.main",
                  bgcolor: esCorrecta ? "success.main" : "background.paper",
                  color: esCorrecta ? "common.white" : "primary.main",
                  fontSize: { xs: 24, md: 30 },
                  fontWeight: 700,
                  opacity: apagada ? 0.25 : 1,
                  transform: esCorrecta ? "scale(1.03)" : "none",
                  transition: "transform 0.2s, opacity 0.2s, background-color 0.2s",
                  animation: apagada ? `${sacudir} 0.35s` : "none",
                  "&:hover": { transform: apagada || correcta !== null ? undefined : "scale(1.02)" },
                  "&.Mui-disabled": { pointerEvents: "none" },
                }}
              >
                {opcion}
              </ButtonBase>
            );
          })}
        </Stack>
      </Stack>
    </Stack>
  );
}
