import { useEffect, useRef, useState } from "react";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { mezclar } from "../../utils/Mezclar";
import CargarImagenes, { Banco } from "./CargarImagenes";
import { JuegoProps } from "./Tipos";

const RONDAS = 8;
const RONDAS_CON_3_ANIMALES = 3; // las primeras rondas tienen 3 animales para elegir; las demás, 4
const CONSIGNA = "Tocá el animal que encaja en la sombra";

// Los animales del juego (sombras-animales) son dibujos de perfil; la sombra es el mismo dibujo pintado de negro.
// Se generan con scripts/generar-personajes.mjs.

// Los lugares de los animales alrededor de la sombra (en %), según cuántos haya. La sombra va siempre en el centro.
const LUGARES: Record<number, { x: number; y: number }[]> = {
  3: [
    { x: 3, y: 4 },
    { x: 67, y: 4 },
    { x: 35, y: 56 },
  ],
  4: [
    { x: 3, y: 4 },
    { x: 67, y: 4 },
    { x: 3, y: 54 },
    { x: 67, y: 54 },
  ],
};
const SOMBRA: Record<number, { x: number; y: number; h: number }> = {
  3: { x: 34, y: 8, h: 40 },
  4: { x: 34, y: 22, h: 56 },
};

interface Opcion {
  animal: string;
  url: string;
}

interface Ronda {
  animal: string; // el que encaja en la sombra
  url: string; // su dibujo: la sombra es este mismo dibujo en negro
  opciones: Opcion[];
}

const sacudir = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;

const unoAlAzar = <T,>(lista: T[]): T => lista[Math.floor(Math.random() * lista.length)];

// Una ronda por animal distinto. El que encaja es del mismo dibujo que la sombra (así coincide hasta hacia dónde mira);
// los otros son animales distintos.
function crearRondas(banco: Banco): Ronda[] {
  const animales = Object.keys(banco).filter((a) => banco[a].length > 0);
  return mezclar(animales)
    .slice(0, RONDAS)
    .map((animal, i) => {
      const url = unoAlAzar(banco[animal]);
      const cantidad = Math.min(i < RONDAS_CON_3_ANIMALES ? 3 : 4, animales.length);
      const otros = mezclar(animales.filter((a) => a !== animal))
        .slice(0, cantidad - 1)
        .map((a) => ({ animal: a, url: unoAlAzar(banco[a]) }));
      return { animal, url, opciones: mezclar([{ animal, url }, ...otros]) };
    });
}

// Primero se descarga la lista de imágenes y recién entonces arranca el juego.
export default function SombrasYAnimales(props: JuegoProps) {
  return <CargarImagenes juego="sombras-animales">{(banco) => <Juego {...props} banco={banco} />}</CargarImagenes>;
}

// Contorno claro alrededor del dibujo, como una pieza de rompecabezas de madera.
const PIEZA =
  "drop-shadow(3px 0 0 #f6e6c6) drop-shadow(-3px 0 0 #f6e6c6) drop-shadow(0 3px 0 #f6e6c6) drop-shadow(0 -3px 0 #f6e6c6) drop-shadow(0 5px 6px rgba(0,0,0,0.35))";

function Juego({ onFinish, banco }: JuegoProps & { banco: Banco }) {
  const [rondas] = useState(() => crearRondas(banco));
  const [indice, setIndice] = useState(0);
  const [apagadas, setApagadas] = useState<string[]>([]);
  const [correcta, setCorrecta] = useState<string | null>(null);
  const [terminado, setTerminado] = useState(false);

  // Lo que se guarda va en refs: los timers leen siempre el valor actual.
  const aciertos = useRef(0);
  const errores = useRef(0);
  const falloEnRonda = useRef(false);
  const inicio = useRef(Date.now());
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pendientes = timers;
    return () => pendientes.current.forEach(clearTimeout);
  }, []);

  if (rondas.length === 0) {
    return <Typography className="py-8 text-center">No hay imágenes cargadas para este juego.</Typography>;
  }

  const ronda = rondas[indice];
  const cantidad = ronda.opciones.length;
  const resuelta = correcta !== null;

  const elegir = (opcion: Opcion) => {
    if (resuelta || terminado || apagadas.includes(opcion.animal)) return;

    if (opcion.animal !== ronda.animal) {
      errores.current += 1;
      falloEnRonda.current = true;
      setApagadas((actuales) => [...actuales, opcion.animal]);
      return;
    }

    // Acierto: cuenta solo si se resolvió al primer intento. La sombra se "completa" con los colores del animal.
    if (!falloEnRonda.current) aciertos.current += 1;
    setCorrecta(opcion.animal);

    if (indice === rondas.length - 1) {
      const final = {
        aciertos: aciertos.current,
        errores: errores.current,
        tiempoSegundos: Math.round((Date.now() - inicio.current) / 1000), // termina con la última respuesta, no con la pantalla de cierre
      };
      timers.current.push(
        window.setTimeout(() => {
          setTerminado(true);
          timers.current.push(window.setTimeout(() => onFinish(final), 1800));
        }, 1300),
      );
    } else {
      timers.current.push(
        window.setTimeout(() => {
          setApagadas([]);
          setCorrecta(null);
          falloEnRonda.current = false;
          setIndice((i) => i + 1);
        }, 1500),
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

  const lugarSombra = SOMBRA[cantidad];

  // La sombra: el dibujo en negro con un "?"; al acertar se completa con sus colores.
  const sombra = (
    <Box
      sx={{
        position: { xs: "relative", md: "absolute" },
        left: { md: `${lugarSombra.x}%` },
        top: { md: `${lugarSombra.y}%` },
        width: { xs: "100%", md: "32%" },
        height: { xs: 170, md: `${lugarSombra.h}%` },
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gridTemplateRows: "minmax(0, 1fr)", // sin esto el dibujo se agranda más que su cuadro
        placeItems: "center",
      }}
    >
      <Box
        component="img"
        src={ronda.url}
        alt="Sombra"
        sx={{
          gridArea: "1 / 1",
          width: "100%",
          height: "100%",
          minHeight: 0,
          objectFit: "contain",
          filter: resuelta ? PIEZA : "brightness(0) drop-shadow(0 2px 0 rgba(255,255,255,0.35))",
          opacity: resuelta ? 1 : 0.72,
          transition: "filter 0.5s, opacity 0.5s",
        }}
      />
      {!resuelta && (
        <Typography
          sx={{
            gridArea: "1 / 1",
            position: "relative",
            zIndex: 1,
            fontSize: { xs: 64, md: 88 },
            fontWeight: 800,
            color: "#f6e6c6",
            lineHeight: 1,
            textShadow: "0 3px 6px rgba(0,0,0,0.5)",
          }}
        >
          ?
        </Typography>
      )}
    </Box>
  );

  return (
    <Stack className="gap-3 py-4">
      <Typography variant="h4" className="font-bold text-center">
        Sombras y animales
      </Typography>
      <Typography variant="h6" color="text.secondary" className="text-center">
        {CONSIGNA}
      </Typography>

      <Box className="min-h-[36px] text-center">
        {resuelta ? (
          <Typography variant="h5" sx={{ color: "success.main" }} className="font-bold">
            ¡Muy bien!
          </Typography>
        ) : (
          apagadas.length > 0 && (
            <Typography variant="h5" sx={{ color: "warning.dark" }} className="font-bold">
              ¡Casi! Probá con otro
            </Typography>
          )
        )}
      </Box>

      {/* El tablero de madera: en pantallas grandes los animales rodean la sombra; en las chicas van en una grilla. */}
      <Box
        sx={{
          position: { md: "relative" },
          width: "100%",
          maxWidth: 900,
          alignSelf: "center",
          height: { md: 540 },
          display: { xs: "flex", md: "block" },
          flexDirection: "column",
          gap: 2,
          p: { xs: 2, md: 0 },
          borderRadius: 4,
          boxShadow: 2,
          overflow: "hidden",
          bgcolor: "#deb078",
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(120,70,30,0.07) 0 2px, transparent 2px 13px), linear-gradient(180deg, rgba(255,255,255,0.14), rgba(0,0,0,0.07))",
        }}
      >
        {sombra}

        <Box sx={{ display: { xs: "grid", md: "contents" }, gridTemplateColumns: "1fr 1fr", gap: 2 }}>
          {ronda.opciones.map((o, i) => {
            const lugar = LUGARES[cantidad][i];
            const apagada = apagadas.includes(o.animal);
            const esCorrecta = correcta === o.animal;
            return (
              <ButtonBase
                key={o.animal}
                onClick={() => elegir(o)}
                disabled={apagada || resuelta}
                aria-label="Animal"
                sx={{
                  position: { xs: "relative", md: "absolute" },
                  left: { md: `${lugar.x}%` },
                  top: { md: `${lugar.y}%` },
                  width: { xs: "100%", md: "30%" },
                  height: { xs: 150, md: "40%" },
                  borderRadius: 3,
                  // El animal acertado "entra" en la sombra: desaparece de su lugar.
                  opacity: apagada ? 0.25 : esCorrecta ? 0 : 1,
                  transform: esCorrecta ? "scale(0.6)" : "none",
                  transition: "transform 0.4s, opacity 0.4s",
                  animation: apagada ? `${sacudir} 0.35s` : "none",
                  "&:hover": { transform: apagada || resuelta ? undefined : "scale(1.04)" },
                  "&.Mui-disabled": { pointerEvents: "none" },
                }}
              >
                <Box
                  component="img"
                  src={o.url}
                  alt=""
                  sx={{ width: "90%", height: "90%", objectFit: "contain", filter: PIEZA }}
                />
                {/* La perilla blanca de la pieza, como en los rompecabezas de madera. */}
                <Box
                  sx={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    width: 16,
                    height: 16,
                    mt: "-8px",
                    ml: "-8px",
                    borderRadius: "50%",
                    bgcolor: "#fffaf0",
                    boxShadow: "0 2px 3px rgba(0,0,0,0.4)",
                  }}
                />
              </ButtonBase>
            );
          })}
        </Box>
      </Box>
    </Stack>
  );
}
