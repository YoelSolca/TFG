using System.Security.Cryptography;
using System.Text;

namespace Backend.Application.Common
{
    // Código de 6 dígitos del segundo factor. Viaja solo en el correo: en la base queda su hash.
    // Seis dígitos son pocas combinaciones, así que el hash solo evita guardar el código en claro; lo que de verdad
    // protege es que vence a los 5 minutos y que Usuario corta los intentos (ver Usuario.VerificarCodigo).
    public static class CodigoVerificacion
    {
        public const int Longitud = 6;

        public static string Generar()
            => RandomNumberGenerator.GetInt32(0, (int)Math.Pow(10, Longitud)).ToString().PadLeft(Longitud, '0');

        // Se mezcla el id del usuario para que el mismo código no dé el mismo hash en dos cuentas distintas.
        public static string Hash(int usuarioId, string codigo)
            => Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes($"{usuarioId}:{codigo}")));
    }
}
