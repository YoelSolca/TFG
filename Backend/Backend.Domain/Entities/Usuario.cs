using System.Security.Cryptography;
using System.Text;
using Backend.Domain.Common;

namespace Backend.Domain.Entities
{
    // Modelo rico: el estado de la cuenta, la contraseña y el historial solo cambian por los métodos de esta clase,
    // que son los que conocen las reglas. Desde afuera se pueden leer, pero no asignar.
    public class Usuario
    {
        public const int MaxIntentosFallidos = 5;
        public static readonly TimeSpan DuracionDelBloqueo = TimeSpan.FromMinutes(15);
        public static readonly TimeSpan VigenciaDelCodigo = TimeSpan.FromMinutes(5);
        public static readonly TimeSpan EsperaParaReenviar = TimeSpan.FromSeconds(30);

        public int PersonaId { get; private set; }
        public Persona Persona { get; private set; } = null!;
        public string CorreoElectronico { get; private set; } = string.Empty;
        public string Contrasenia { get; private set; } = string.Empty;
        public DateTime FechaAlta { get; private set; }
        public string? TokenRestablecimiento { get; private set; }
        public DateTime FechaExpiracionTokenRestablecimiento { get; private set; }
        public DateTime FechaRecuperacion { get; private set; }
        public string? CodigoHash { get; private set; }
        public DateTime? CodigoExpiraEn { get; private set; }
        public int IntentosFallidos { get; private set; }
        public DateTime? BloqueadoHasta { get; private set; }
        public RolUsuario Rol { get; private set; }
        public EstadoCuenta Estado { get; private set; } = EstadoCuenta.Pendiente;
        public DateTime FechaSolicitud { get; private set; }
        public bool AceptoTerminos { get; private set; }
        public DateTime? FechaAceptacionTerminos { get; private set; }

        // El historial solo se agrega a través de CambiarEstado: hacia afuera es de solo lectura.
        private readonly List<HistorialEstadoCuenta> _historial = new();
        public IReadOnlyCollection<HistorialEstadoCuenta> Historial => _historial;

        // Para Entity Framework, que crea la entidad vacía y después carga sus datos.
        private Usuario() { }

        public Usuario(string correoElectronico, string contraseniaHash, RolUsuario rol, DateTime ahora,
            bool aceptoTerminos, EstadoCuenta estado = EstadoCuenta.Pendiente)
        {
            CorreoElectronico = correoElectronico;
            Contrasenia = contraseniaHash;
            Rol = rol;
            Estado = estado;
            FechaAlta = ahora;
            FechaSolicitud = ahora;
            AceptoTerminos = aceptoTerminos;
            FechaAceptacionTerminos = ahora;
        }

        // Cambia el estado de la cuenta respetando las reglas y deja el registro en el historial.
        // El motivo es opcional (el panel de administración permite no indicarlo).
        public ResultadoDominio CambiarEstado(EstadoCuenta nuevo, int administradorId, string? motivo, DateTime ahora)
        {
            if (nuevo == Estado)
            {
                return ResultadoDominio.Falla($"La cuenta ya está {Estado}.");
            }

            if (!TransicionPermitida(Estado, nuevo))
            {
                return ResultadoDominio.Falla($"No se puede pasar una cuenta de {Estado} a {nuevo}.");
            }

            _historial.Add(new HistorialEstadoCuenta(administradorId, Estado, nuevo, motivo, ahora));
            Estado = nuevo;
            return ResultadoDominio.Ok();
        }

        // Pendiente se aprueba o se rechaza; una aprobada se suspende o vuelve a pendiente;
        // una rechazada o suspendida se puede aprobar de nuevo.
        private static bool TransicionPermitida(EstadoCuenta desde, EstadoCuenta hasta) => (desde, hasta) switch
        {
            (EstadoCuenta.Pendiente, EstadoCuenta.Aprobado) => true,
            (EstadoCuenta.Pendiente, EstadoCuenta.Rechazado) => true,
            (EstadoCuenta.Aprobado, EstadoCuenta.Suspendido) => true,
            (EstadoCuenta.Aprobado, EstadoCuenta.Pendiente) => true,
            (EstadoCuenta.Rechazado, EstadoCuenta.Aprobado) => true,
            (EstadoCuenta.Suspendido, EstadoCuenta.Aprobado) => true,
            _ => false
        };

        // El correo es con lo que se entra a la cuenta: no puede quedar vacío.
        public ResultadoDominio CambiarCorreo(string correoElectronico)
        {
            if (string.IsNullOrWhiteSpace(correoElectronico))
            {
                return ResultadoDominio.Falla("El correo electrónico es obligatorio.");
            }

            CorreoElectronico = correoElectronico.Trim().ToLowerInvariant();
            return ResultadoDominio.Ok();
        }

        // Cambio de contraseña hecho por el propio usuario: si había un enlace de recuperación pendiente, deja de servir.
        public void CambiarContrasenia(string contraseniaHash)
        {
            Contrasenia = contraseniaHash;
            TokenRestablecimiento = null;
            FechaExpiracionTokenRestablecimiento = DateTime.MinValue;
        }

        // Contraseña nueva elegida a través del enlace de recuperación: además se registra cuándo ocurrió.
        public void RestablecerContrasenia(string contraseniaHash, DateTime ahora)
        {
            CambiarContrasenia(contraseniaHash);
            FechaRecuperacion = ahora;
        }

        public void GuardarTokenDeRestablecimiento(string tokenHash, DateTime expiracion)
        {
            TokenRestablecimiento = tokenHash;
            FechaExpiracionTokenRestablecimiento = expiracion;
        }

        // ---- Ingreso con doble factor ----

        public bool EstaBloqueado(DateTime ahora) => BloqueadoHasta.HasValue && BloqueadoHasta.Value > ahora;

        // Cuándo se puede pedir otro código (30 segundos después de haber enviado el anterior); null si no hay uno pendiente.
        public DateTime? ReenvioDisponibleEn => CodigoExpiraEn?.Subtract(VigenciaDelCodigo).Add(EsperaParaReenviar);

        public int MinutosDeBloqueoRestantes(DateTime ahora)
            => BloqueadoHasta.HasValue ? Math.Max(1, (int)Math.Ceiling((BloqueadoHasta.Value - ahora).TotalMinutes)) : 0;

        // Primer factor fallido. Al llegar al máximo, la cuenta se bloquea y el código que hubiera pendiente deja de servir.
        public void RegistrarContraseniaIncorrecta(DateTime ahora)
        {
            if (EstaBloqueado(ahora))
            {
                return;
            }

            RegistrarFallo(ahora);
        }

        // Guarda un código nuevo (ya hasheado) que reemplaza al anterior. No se puede pedir con la cuenta bloqueada
        // ni antes de que pasen 30 segundos desde el último envío.
        public ResultadoDominio GenerarCodigo(string codigoHash, DateTime ahora)
        {
            if (EstaBloqueado(ahora))
            {
                return ResultadoDominio.Falla(MensajeDeBloqueo(ahora));
            }

            if (ReenvioDisponibleEn is { } disponible && ahora < disponible)
            {
                var segundos = (int)Math.Ceiling((disponible - ahora).TotalSeconds);
                return ResultadoDominio.Falla($"Esperá {segundos} segundos para pedir un código nuevo.");
            }

            CodigoHash = codigoHash;
            CodigoExpiraEn = ahora.Add(VigenciaDelCodigo);
            return ResultadoDominio.Ok();
        }

        // Segundo factor. Si es correcto, el código se consume y se limpian los intentos: recién ahí el ingreso está completo.
        // Un código vencido o inexistente no cuenta como intento (no hay nada que adivinar).
        public ResultadoDominio VerificarCodigo(string codigoHash, DateTime ahora)
        {
            if (EstaBloqueado(ahora))
            {
                return ResultadoDominio.Falla(MensajeDeBloqueo(ahora));
            }

            if (CodigoHash is null || CodigoExpiraEn is null || CodigoExpiraEn <= ahora)
            {
                return ResultadoDominio.Falla("El código venció. Pedí uno nuevo.");
            }

            if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(CodigoHash), Encoding.UTF8.GetBytes(codigoHash)))
            {
                RegistrarFallo(ahora);
                return ResultadoDominio.Falla(EstaBloqueado(ahora)
                    ? $"Superaste el máximo de intentos. La cuenta quedó bloqueada por {DuracionDelBloqueo.TotalMinutes:0} minutos."
                    : $"Código incorrecto. Te quedan {MaxIntentosFallidos - IntentosFallidos} intentos.");
            }

            CodigoHash = null;
            CodigoExpiraEn = null;
            IntentosFallidos = 0;
            BloqueadoHasta = null;
            return ResultadoDominio.Ok();
        }

        public string MensajeDeBloqueo(DateTime ahora)
            => $"La cuenta está bloqueada temporalmente por demasiados intentos. Probá de nuevo en {MinutosDeBloqueoRestantes(ahora)} minutos.";

        private void RegistrarFallo(DateTime ahora)
        {
            IntentosFallidos++;
            if (IntentosFallidos < MaxIntentosFallidos)
            {
                return;
            }

            BloqueadoHasta = ahora.Add(DuracionDelBloqueo);
            IntentosFallidos = 0;
            CodigoHash = null;
            CodigoExpiraEn = null;
        }
    }
}
