import { useCallback, useEffect, useRef, useState } from "react";
import { Box, ButtonBase, IconButton, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import BackspaceIcon from "@mui/icons-material/Backspace";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import { mezclar } from "../../utils/Mezclar";
import CargarImagenes, { Banco } from "./CargarImagenes";
import { JuegoProps } from "./Tipos";

const PALABRAS_POR_PARTIDA = 8;
const CONSIGNA = "Escuchá la palabra y escribila";
const FILAS_TECLADO = ["QWERTYUIOP", "ASDFGHJKLÑ", "ZXCVBNM"];

// Las imágenes del juego (dictado) están en el repositorio de imágenes; el nombre de cada dibujo es la palabra, sin tilde
// (el teclado no tiene tildes). Se generan con scripts/generar-personajes.mjs.
// La palabra se dice con la voz del dispositivo (speechSynthesis), así que no hace falta ningún archivo de audio.

interface Ronda {
  palabra: string;
  imagen: string;
}

const sacudir = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;

// 8 palabras al azar, de la más corta a la más larga.
function crearRondas(banco: Banco): Ronda[] {
  return mezclar(Object.keys(banco).filter((p) => banco[p].length > 0))
    .slice(0, PALABRAS_POR_PARTIDA)
    .sort((a, b) => a.length - b.length)
    .map((palabra) => ({ palabra, imagen: banco[palabra][Math.floor(Math.random() * banco[palabra].length)] }));
}

// Dice la palabra en voz alta, despacio. Si el navegador no tiene voz, no pasa nada: queda el dibujo.
// Cómo se pronuncian las que llevan tilde, para que la voz acentúe bien.
const COMO_SE_DICE: Record<string, string> = { arbol: "árbol" };

function decir(palabra: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const voz = new SpeechSynthesisUtterance(COMO_SE_DICE[palabra] ?? palabra);
  voz.lang = "es-AR";
  voz.rate = 0.75;
  window.speechSynthesis.speak(voz);
}

// Primero se descarga la lista de imágenes y recién entonces arranca el juego.
export default function DictadoDePalabras(props: JuegoProps) {
  return <CargarImagenes juego="dictado">{(banco) => <Juego {...props} banco={banco} />}</CargarImagenes>;
}

function Juego({ onFinish, banco }: JuegoProps & { banco: Banco }) {
  const [rondas] = useState(() => crearRondas(banco));
  const [indice, setIndice] = useState(0);
  const [escrita, setEscrita] = useState("");
  const [estado, setEstado] = useState<"jugando" | "bien" | "casi">("jugando");
  const [terminado, setTerminado] = useState(false);

  // Lo que se guarda va en refs: los timers leen siempre el valor actual.
  const aciertos = useRef(0);
  const errores = useRef(0);
  const falloEnPalabra = useRef(false);
  const inicio = useRef(Date.now());
  const timers = useRef<number[]>([]);

  const ronda = rondas[indice];
  const largo = ronda?.palabra.length ?? 0;

  // Al empezar cada palabra se dice sola; el botón del parlante la repite.
  useEffect(() => {
    if (!ronda) return;
    const t = window.setTimeout(() => decir(ronda.palabra), 500);
    return () => clearTimeout(t);
  }, [ronda]);

  useEffect(() => {
    const pendientes = timers;
    return () => {
      pendientes.current.forEach(clearTimeout);
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const revisar = useCallback(
    (texto: string) => {
      if (texto !== ronda.palabra.toUpperCase()) {
        errores.current += 1;
        falloEnPalabra.current = true;
        setEstado("casi");
        timers.current.push(
          window.setTimeout(() => {
            setEscrita("");
            setEstado("jugando");
            decir(ronda.palabra);
          }, 1300),
        );
        return;
      }

      // Acierto: cuenta solo si la palabra se escribió bien al primer intento.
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
            setEscrita("");
            setEstado("jugando");
            falloEnPalabra.current = false;
            setIndice((i) => i + 1);
          }, 1300),
        );
      }
    },
    [ronda, indice, rondas.length, onFinish],
  );

  const escribir = useCallback(
    (letra: string) => {
      if (estado !== "jugando" || escrita.length >= largo) return;
      const nueva = escrita + letra;
      setEscrita(nueva);
      if (nueva.length === largo) revisar(nueva);
    },
    [estado, escrita, largo, revisar],
  );

  const borrar = useCallback(() => {
    if (estado !== "jugando") return;
    setEscrita((t) => t.slice(0, -1)); // corregir no cuenta como error
  }, [estado]);

  // También se puede escribir con el teclado de la computadora.
  useEffect(() => {
    const alApretar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Backspace") borrar();
      else if (/^[a-zñA-ZÑ]$/.test(e.key)) escribir(e.key.toUpperCase());
    };
    window.addEventListener("keydown", alApretar);
    return () => window.removeEventListener("keydown", alApretar);
  }, [escribir, borrar]);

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

  return (
    <Stack className="gap-3 py-4">
      <Typography variant="h4" className="font-bold text-center">
        Dictado de palabras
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
        className="items-center gap-5"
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
        <Stack direction="row" className="items-center gap-4">
          <Box component="img" src={ronda.imagen} alt="" sx={{ height: { xs: 120, md: 180 }, objectFit: "contain" }} />
          <IconButton
            onClick={() => decir(ronda.palabra)}
            aria-label="Escuchar la palabra otra vez"
            sx={{
              bgcolor: "primary.main",
              color: "common.white",
              width: 72,
              height: 72,
              "&:hover": { bgcolor: "primary.dark" },
            }}
          >
            <VolumeUpIcon sx={{ fontSize: 40 }} />
          </IconButton>
        </Stack>

        {/* Una casilla por letra de la palabra. */}
        <Stack
          direction="row"
          useFlexGap
          className="gap-2 justify-center flex-wrap"
          sx={{ animation: estado === "casi" ? `${sacudir} 0.35s` : "none" }}
        >
          {Array.from({ length: largo }, (_, i) => {
            const letra = escrita[i];
            return (
              <Box
                key={i}
                sx={{
                  width: { xs: 48, md: 64 },
                  height: { xs: 56, md: 72 },
                  display: "grid",
                  placeItems: "center",
                  borderRadius: 3,
                  border: 4,
                  borderStyle: letra ? "solid" : "dashed",
                  borderColor: estado === "bien" ? "success.main" : "primary.main",
                  bgcolor: estado === "bien" ? "success.main" : "background.paper",
                  color: estado === "bien" ? "common.white" : "primary.main",
                  fontSize: { xs: 28, md: 40 },
                  fontWeight: 700,
                  transition: "background-color 0.2s, border-color 0.2s",
                }}
              >
                {letra ?? ""}
              </Box>
            );
          })}
        </Stack>

        {/* El teclado en pantalla. */}
        <Stack className="gap-1.5 items-center" sx={{ width: "100%" }}>
          {FILAS_TECLADO.map((fila, n) => (
            <Stack key={fila} direction="row" className="gap-1.5 justify-center" sx={{ width: "100%" }}>
              {fila.split("").map((l) => (
                <ButtonBase
                  key={l}
                  onClick={() => escribir(l)}
                  disabled={estado !== "jugando"}
                  aria-label={`Letra ${l}`}
                  sx={{
                    flex: "1 1 0",
                    maxWidth: 56,
                    height: { xs: 44, md: 56 },
                    borderRadius: 2,
                    bgcolor: "primary.main",
                    color: "common.white",
                    fontSize: { xs: 20, md: 26 },
                    fontWeight: 700,
                    "&:hover": { bgcolor: "primary.dark" },
                    "&.Mui-disabled": { pointerEvents: "none" },
                  }}
                >
                  {l}
                </ButtonBase>
              ))}
              {n === FILAS_TECLADO.length - 1 && (
                <ButtonBase
                  onClick={borrar}
                  disabled={estado !== "jugando" || escrita.length === 0}
                  aria-label="Borrar la última letra"
                  sx={{
                    flex: "2 1 0",
                    maxWidth: 112,
                    height: { xs: 44, md: 56 },
                    borderRadius: 2,
                    border: 3,
                    borderColor: "primary.main",
                    color: "primary.main",
                    "&.Mui-disabled": { opacity: 0.4 },
                  }}
                >
                  <BackspaceIcon />
                </ButtonBase>
              )}
            </Stack>
          ))}
        </Stack>
      </Stack>
    </Stack>
  );
}
