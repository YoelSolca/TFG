import { useEffect, useRef, useState } from "react";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { mezclar } from "../../utils/Mezclar";
import CargarImagenes, { Banco } from "./CargarImagenes";
import { JuegoProps } from "./Tipos";

const PALABRAS_POR_PARTIDA = 8;
const CONSIGNA = "Ordená las letras para formar la palabra";

// Las imágenes del juego (ordena-letras) están en el repositorio de imágenes; el nombre de cada dibujo es la palabra.
// Se generan con scripts/generar-personajes.mjs.

interface Ficha {
  id: number;
  letra: string;
}

interface Ronda {
  palabra: string;
  imagen: string;
  fichas: Ficha[]; // las letras desordenadas
}

const sacudir = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;

// Las letras mezcladas, sin que queden ya en el orden correcto.
function mezclarLetras(palabra: string): Ficha[] {
  const fichas = palabra.split("").map((l, id) => ({ id, letra: l.toUpperCase() }));
  let mezcladas = mezclar(fichas);
  for (let i = 0; i < 20 && mezcladas.map((f) => f.letra).join("") === palabra.toUpperCase(); i++) {
    mezcladas = mezclar(fichas);
  }
  return mezcladas;
}

// 8 palabras al azar, de la más corta a la más larga.
function crearRondas(banco: Banco): Ronda[] {
  return mezclar(Object.keys(banco).filter((p) => banco[p].length > 0))
    .slice(0, PALABRAS_POR_PARTIDA)
    .sort((a, b) => a.length - b.length)
    .map((palabra) => ({
      palabra,
      imagen: banco[palabra][Math.floor(Math.random() * banco[palabra].length)],
      fichas: mezclarLetras(palabra),
    }));
}

// Primero se descarga la lista de imágenes y recién entonces arranca el juego.
export default function OrdenaLasLetras(props: JuegoProps) {
  return <CargarImagenes juego="ordena-letras">{(banco) => <Juego {...props} banco={banco} />}</CargarImagenes>;
}

function Juego({ onFinish, banco }: JuegoProps & { banco: Banco }) {
  const [rondas] = useState(() => crearRondas(banco));
  const [indice, setIndice] = useState(0);
  const [puestas, setPuestas] = useState<number[]>([]); // ids de las fichas que están en las casillas, en orden
  const [estado, setEstado] = useState<"jugando" | "bien" | "casi">("jugando");
  const [terminado, setTerminado] = useState(false);

  // Lo que se guarda va en refs: los timers leen siempre el valor actual.
  const aciertos = useRef(0);
  const errores = useRef(0);
  const falloEnPalabra = useRef(false);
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
  const letraDe = (id: number) => ronda.fichas.find((f) => f.id === id)!.letra;

  const revisar = (ids: number[]) => {
    const formada = ids.map(letraDe).join("");
    if (formada !== ronda.palabra.toUpperCase()) {
      errores.current += 1;
      falloEnPalabra.current = true;
      setEstado("casi");
      // Las letras vuelven abajo para intentarlo de nuevo.
      timers.current.push(
        window.setTimeout(() => {
          setPuestas([]);
          setEstado("jugando");
        }, 1200),
      );
      return;
    }

    // Acierto: cuenta solo si la palabra se formó al primer intento.
    if (!falloEnPalabra.current) aciertos.current += 1;
    setEstado("bien");

    if (indice === rondas.length - 1) {
      const final = {
        aciertos: aciertos.current,
        errores: errores.current,
        tiempoSegundos: Math.round((Date.now() - inicio.current) / 1000), // termina con la última palabra, no con la pantalla de cierre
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
          setPuestas([]);
          setEstado("jugando");
          falloEnPalabra.current = false;
          setIndice((i) => i + 1);
        }, 1300),
      );
    }
  };

  // Tocar una letra de abajo la pasa a la próxima casilla libre.
  const poner = (id: number) => {
    if (estado !== "jugando" || puestas.includes(id)) return;
    const nuevas = [...puestas, id];
    setPuestas(nuevas);
    if (nuevas.length === ronda.fichas.length) revisar(nuevas);
  };

  // Tocar una letra ya puesta la devuelve abajo (corregir no cuenta como error).
  const sacar = (id: number) => {
    if (estado !== "jugando") return;
    setPuestas((actuales) => actuales.filter((x) => x !== id));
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

  const tamanio = { xs: 52, md: 72 };
  const baldosa = {
    width: tamanio,
    height: tamanio,
    borderRadius: 3,
    fontSize: { xs: 28, md: 40 },
    fontWeight: 700,
  };

  return (
    <Stack className="gap-3 py-4">
      <Typography variant="h4" className="font-bold text-center">
        Ordená las letras
      </Typography>
      <Typography variant="h6" color="text.secondary" className="text-center">
        {CONSIGNA}
      </Typography>

      <Box className="min-h-[36px] text-center">
        {estado === "bien" && (
          <Typography variant="h5" sx={{ color: "success.main" }} className="font-bold">
            ¡Muy bien!
          </Typography>
        )}
        {estado === "casi" && (
          <Typography variant="h5" sx={{ color: "warning.dark" }} className="font-bold">
            ¡Casi! Probá de nuevo
          </Typography>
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
        <Box component="img" src={ronda.imagen} alt="" sx={{ height: { xs: 150, md: 220 }, objectFit: "contain" }} />

        {/* Las casillas: una por letra; se llenan de izquierda a derecha. */}
        <Stack
          direction="row"
          useFlexGap
          className="gap-2 justify-center flex-wrap"
          sx={{ animation: estado === "casi" ? `${sacudir} 0.35s` : "none" }}
        >
          {ronda.fichas.map((_, i) => {
            const id = puestas[i];
            const ocupada = id !== undefined;
            return (
              <ButtonBase
                key={i}
                onClick={() => ocupada && sacar(id)}
                disabled={!ocupada || estado !== "jugando"}
                aria-label={ocupada ? `Letra ${letraDe(id)}, tocá para sacarla` : "Casilla vacía"}
                sx={{
                  ...baldosa,
                  border: 4,
                  borderStyle: ocupada ? "solid" : "dashed",
                  borderColor: estado === "bien" ? "success.main" : "primary.main",
                  bgcolor: estado === "bien" ? "success.main" : "background.paper",
                  color: estado === "bien" ? "common.white" : "primary.main",
                  transition: "background-color 0.2s, border-color 0.2s",
                  "&.Mui-disabled": { pointerEvents: "none" },
                }}
              >
                {ocupada ? letraDe(id) : ""}
              </ButtonBase>
            );
          })}
        </Stack>

        {/* Las letras desordenadas: las que ya se pusieron dejan su lugar vacío para que las demás no se muevan. */}
        <Stack direction="row" useFlexGap className="gap-2 justify-center flex-wrap">
          {ronda.fichas.map((f) => (
            <ButtonBase
              key={f.id}
              onClick={() => poner(f.id)}
              disabled={puestas.includes(f.id) || estado !== "jugando"}
              aria-label={`Letra ${f.letra}`}
              sx={{
                ...baldosa,
                bgcolor: "primary.main",
                color: "common.white",
                visibility: puestas.includes(f.id) ? "hidden" : "visible",
                transition: "transform 0.15s",
                "&:hover": { transform: "scale(1.06)" },
                "&.Mui-disabled": { pointerEvents: "none" },
              }}
            >
              {f.letra}
            </ButtonBase>
          ))}
        </Stack>
      </Stack>
    </Stack>
  );
}
