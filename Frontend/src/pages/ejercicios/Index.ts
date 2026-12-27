import ComprensionDeTexto from "./ComprensionDeTexto";
import ConectarPalabras from "./ConectarPalabras";
import DictadoDePalabras from "./DictadoDePalabras";
import ImagenIgual from "./ImagenIgual";
import Memorama from "./Memorama";
import SombrasYAnimales from "./SombrasYAnimales";
import OrdenaLasLetras from "./OrdenaLasLetras";
import RepetiLaSecuencia from "./RepetiLaSecuencia";
import SeriesNumericas from "./SeriesNumericas";
import SumasYRestas from "./SumasYRestas";
import { Juego } from "./Tipos";

// Qué juego corresponde a cada ejercicio del catálogo (por su id). Los que no están acá todavía no tienen juego.
export const JUEGOS: Record<number, Juego> = {
  1: ImagenIgual, // Encontrá la imagen igual
  2: SombrasYAnimales, // Sombras y animales
  4: Memorama, // Memorama
  5: ConectarPalabras, // Conectar palabras
  6: ComprensionDeTexto, // Comprensión de texto
  7: DictadoDePalabras, // Dictado de palabras
  8: SumasYRestas, // Sumas y restas
  9: SeriesNumericas, // Series numéricas
  11: RepetiLaSecuencia, // Repetí la secuencia
  12: OrdenaLasLetras, // Ordená las letras
};
