import { useEffect, useRef, useState } from "react";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CargarImagenes, { Banco } from "./CargarImagenes";
import { JuegoProps } from "./Tipos";
import { mezclar } from "../../utils/Mezclar";

const RONDAS = 10;
const CONSIGNA = "Mirá el modelo y tocá la imagen que es igual";
// En cada ronda se ven 6 imágenes: el modelo (con marco azul) y 5 opciones, una de las cuales es igual al modelo.
const OPCIONES_POR_RONDA = 5;

// Cada personaje de las imágenes del juego (busca-el-igual) y sus dibujos son el banco de una ronda.
// Se generan con scripts/generar-personajes.mjs. Se usan solo los personajes con 5 o más dibujos.

// Los 6 lugares de la escena (en %): 3 columnas y 2 filas. El modelo ocupa siempre el de arriba a la derecha.
const LUGARES = [
  { x: 2, y: 5 },
  { x: 35, y: 5 },
  { x: 67, y: 5 },
  { x: 2, y: 55 },
  { x: 35, y: 55 },
  { x: 67, y: 55 },
];
const LUGAR_MODELO = 2;

interface Opcion {
  url: string;
  x: number;
  y: number;
  // Pequeño desvío para que ninguna ronda se vea igual a otra.
  dx: number;
  dy: number;
}

interface Ronda {
  modelo: Opcion;
  opciones: Opcion[];
}

const sacudir = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;

const entre = (min: number, max: number) => Math.round(min + Math.random() * (max - min));
const enLugar = (url: string, lugar: number): Opcion => ({
  url,
  x: LUGARES[lugar].x,
  y: LUGARES[lugar].y,
  dx: entre(-8, 8),
  dy: entre(-4, 4),
});

// Una ronda por personaje distinto. El modelo es uno de los dibujos y vuelve a estar entre las opciones: esa es la respuesta.
function crearRondas(banco: Banco): Ronda[] {
  const lugaresOpciones = LUGARES.map((_, i) => i).filter((i) => i !== LUGAR_MODELO);
  return mezclar(Object.keys(banco).filter((p) => banco[p].length >= OPCIONES_POR_RONDA))
    .slice(0, RONDAS)
    .map((personaje) => {
      const dibujos = mezclar(banco[personaje]).slice(0, OPCIONES_POR_RONDA);
      const lugares = mezclar(lugaresOpciones);
      return {
        modelo: enLugar(dibujos[Math.floor(Math.random() * dibujos.length)], LUGAR_MODELO),
        opciones: dibujos.map((url, i) => enLugar(url, lugares[i])),
      };
    });
}

// Primero se descarga la lista de imágenes y recién entonces arranca el juego.
export default function ImagenIgual(props: JuegoProps) {
  return <CargarImagenes juego="busca-el-igual">{(banco) => <Juego {...props} banco={banco} />}</CargarImagenes>;
}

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
    return () => {
      pendientes.current.forEach(clearTimeout);
    };
  }, []);

  const ronda = rondas[indice];

  const resultado = () => ({
    aciertos: aciertos.current,
    errores: errores.current,
    tiempoSegundos: Math.round((Date.now() - inicio.current) / 1000),
  });

  const elegirOpcion = (o: Opcion) => {
    if (correcta || terminado || apagadas.includes(o.url)) return;

    if (o.url !== ronda.modelo.url) {
      errores.current += 1;
      falloEnRonda.current = true;
      setApagadas((actuales) => [...actuales, o.url]);
      return;
    }

    // Acierto: cuenta solo si la ronda se resolvió al primer intento.
    if (!falloEnRonda.current) aciertos.current += 1;
    setCorrecta(o.url);

    if (indice === rondas.length - 1) {
      const final = resultado(); // el tiempo termina con la última respuesta, no con la pantalla de cierre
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
          falloEnRonda.current = false;
          setIndice((i) => i + 1);
        }, 1000),
      );
    }
  };

  if (rondas.length === 0) {
    return <Typography className="py-8 text-center">No hay imágenes cargadas para este juego.</Typography>;
  }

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

  // Tamaño y lugar de cada imagen: en pantallas grandes quedan repartidas, en las chicas pasan a una grilla de 2 columnas.
  const posicion = (o: Opcion) => ({
    position: { xs: "relative", md: "absolute" },
    left: { md: `${o.x}%` },
    top: { md: `${o.y}%` },
    ml: { md: `${o.dx}px` },
    mt: { md: `${o.dy}px` },
    width: { xs: "100%", md: "30%" },
    height: { xs: 150, md: 215 },
  });

  // El dibujo se ajusta al recuadro (sin salirse ni deformarse): va "pegado" a los 4 lados menos un margen.
  const dibujo = {
    position: "absolute",
    top: 8,
    left: 8,
    width: "calc(100% - 16px)",
    height: "calc(100% - 16px)",
    objectFit: "contain",
  } as const;

  return (
    <Stack className="gap-3 py-4">
      <Stack direction="row" useFlexGap className="items-center justify-center gap-2 flex-wrap">
        <Typography variant="h4" className="font-bold">
          Encontrá la imagen igual
        </Typography>
      </Stack>
      <Typography variant="h6" color="text.secondary" className="text-center">
        {CONSIGNA}
      </Typography>

      <Box className="min-h-[36px] text-center">
        {correcta ? (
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

      <Box
        sx={{
          position: { md: "relative" },
          width: "100%",
          maxWidth: 1000, // en pantallas muy anchas las imágenes quedarían demasiado separadas
          alignSelf: "center",
          height: { md: 520 },
          display: { xs: "grid", md: "block" },
          gridTemplateColumns: "1fr 1fr",
          gap: 2,
          bgcolor: "background.paper",
          borderRadius: 4,
          boxShadow: 2,
          p: { xs: 2, md: 0 },
          overflow: "hidden",
        }}
      >
        {/* El modelo: la misma imagen que una de las opciones, con marco azul y sin poder tocarse. */}
        <Box
          sx={{
            ...posicion(ronda.modelo),
            p: 1,
            border: 4,
            borderColor: "primary.dark",
            borderRadius: 3,
          }}
        >
          <Box component="img" src={ronda.modelo.url} alt="Modelo" sx={dibujo} />
        </Box>

        {ronda.opciones.map((o) => {
          const apagada = apagadas.includes(o.url);
          const esCorrecta = correcta === o.url;
          return (
            <ButtonBase
              key={o.url}
              onClick={() => elegirOpcion(o)}
              disabled={apagada || Boolean(correcta)}
              aria-label="Opción"
              sx={{
                ...posicion(o),
                border: 4,
                borderColor: esCorrecta ? "primary.dark" : "transparent",
                borderRadius: 3,
                bgcolor: "background.paper",
                opacity: apagada ? 0.25 : 1,
                transform: esCorrecta ? "scale(1.06)" : "none",
                transition: "transform 0.2s, opacity 0.2s, border-color 0.2s",
                animation: apagada ? `${sacudir} 0.35s` : "none",
                "&:hover": { transform: apagada || correcta ? undefined : "scale(1.04)" },
                "&.Mui-disabled": { pointerEvents: "none" },
              }}
            >
              <Box component="img" src={o.url} alt="" sx={dibujo} />
              {esCorrecta && (
                <CheckCircleIcon
                  sx={{ position: "absolute", top: -12, right: -12, color: "success.main", fontSize: 36 }}
                />
              )}
            </ButtonBase>
          );
        })}
      </Box>
    </Stack>
  );
}
