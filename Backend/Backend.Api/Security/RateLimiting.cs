using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Threading.RateLimiting;
using Backend.Infrastructure.Security;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace Backend.Api.Security
{
    // Nombres de las políticas de límite de pedidos; se definen acá y se usan en los controladores con [EnableRateLimiting(...)].
    public static class PoliticasLimite
    {
        public const string Autenticacion = "Autenticacion";
        public const string Recuperacion = "Recuperacion";
        public const string Informes = "Informes";
    }

    // Un límite: cuántos pedidos se permiten en una ventana de tiempo.
    public class LimiteOptions
    {
        [Range(1, int.MaxValue)]
        public int Pedidos { get; set; }

        [Range(1, int.MaxValue)]
        public int VentanaSegundos { get; set; }
    }

    // Se lee de la sección "RateLimiting" del appsettings, para ajustar los límites sin tocar el código.
    public class RateLimitingOptions
    {
        public const string SectionName = "RateLimiting";

        public bool Habilitado { get; set; } = true;
        [ValidateObjectMembers] public LimiteOptions General { get; set; } = new() { Pedidos = 100, VentanaSegundos = 60 };
        [ValidateObjectMembers] public LimiteOptions Autenticacion { get; set; } = new() { Pedidos = 10, VentanaSegundos = 60 };
        [ValidateObjectMembers] public LimiteOptions Recuperacion { get; set; } = new() { Pedidos = 5, VentanaSegundos = 60 };
        [ValidateObjectMembers] public LimiteOptions Informes { get; set; } = new() { Pedidos = 5, VentanaSegundos = 3600 };
    }

    public static class RateLimitingExtensions
    {
        public static IServiceCollection AddLimiteDePedidos(this IServiceCollection services, IConfiguration configuration)
        {
            // Los límites se registran como opciones y se validan al arrancar: un valor en cero falla enseguida y con un mensaje claro.
            services.AddOptions<RateLimitingOptions>()
                .Bind(configuration.GetSection(RateLimitingOptions.SectionName))
                .ValidateDataAnnotations()
                .ValidateOnStart();

            services.AddRateLimiter(_ => { });
            services.AddOptions<RateLimiterOptions>().Configure<IOptions<RateLimitingOptions>>((limiter, configurados) =>
            {
                var opciones = configurados.Value;
                limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

                // Al pasarse del límite: 429 con "Retry-After" y un mensaje claro, en el mismo formato de error del resto de la API.
                limiter.OnRejected = async (contexto, ct) =>
                {
                    var http = contexto.HttpContext;
                    var espera = contexto.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter) ? (int)Math.Ceiling(retryAfter.TotalSeconds) : (int?)null;
                    if (espera is not null) http.Response.Headers.RetryAfter = espera.Value.ToString(CultureInfo.InvariantCulture);

                    http.Response.StatusCode = StatusCodes.Status429TooManyRequests;
                    await http.Response.WriteAsJsonAsync(new ProblemDetails
                    {
                        Status = StatusCodes.Status429TooManyRequests,
                        Title = "RATE_LIMITED",
                        Detail = espera is null
                            ? "Hiciste demasiados pedidos. Esperá un momento y volvé a intentar."
                            : $"Hiciste demasiados pedidos. Esperá {TiempoLegible(espera.Value)} y volvé a intentar.",
                    }, ct);
                };

                if (!opciones.Habilitado) return;

                // Tope general: por usuario si ya ingresó, o por IP si no.
                limiter.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(http =>
                    RateLimitPartition.GetFixedWindowLimiter("general:" + Clave(http), _ => Ventana(opciones.General)));

                // Fuerza bruta contra el ingreso y el código de verificación: por IP.
                limiter.AddPolicy(PoliticasLimite.Autenticacion, http =>
                    RateLimitPartition.GetFixedWindowLimiter("auth:" + Ip(http), _ => Ventana(opciones.Autenticacion)));

                // Recuperación de contraseña: por IP, para que no se use para mandar correos en masa.
                limiter.AddPolicy(PoliticasLimite.Recuperacion, http =>
                    RateLimitPartition.GetFixedWindowLimiter("recuperacion:" + Ip(http), _ => Ventana(opciones.Recuperacion)));

                // Informes con IA: cada uno gasta la clave de Anthropic, así que se limitan por usuario.
                limiter.AddPolicy(PoliticasLimite.Informes, http =>
                    RateLimitPartition.GetFixedWindowLimiter("informes:" + Clave(http), _ => Ventana(opciones.Informes)));
            });

            return services;
        }

        private static FixedWindowRateLimiterOptions Ventana(LimiteOptions limite) => new()
        {
            PermitLimit = limite.Pedidos,
            Window = TimeSpan.FromSeconds(limite.VentanaSegundos),
            QueueLimit = 0, // los pedidos de más se rechazan, no esperan en cola
        };

        private static string Ip(HttpContext http) => http.Connection.RemoteIpAddress?.ToString() ?? "desconocida";

        // El id del usuario si hay sesión; si no, la IP.
        private static string Clave(HttpContext http) =>
            http.User.FindFirst(JwtTokenGenerator.UserClaim)?.Value is { } id ? "usuario:" + id : "ip:" + Ip(http);

        private static string TiempoLegible(int segundos)
        {
            var (cantidad, unidad) = segundos switch
            {
                < 60 => (segundos, "segundo"),
                < 3600 => ((int)Math.Ceiling(segundos / 60.0), "minuto"),
                _ => ((int)Math.Ceiling(segundos / 3600.0), "hora"),
            };
            return cantidad == 1 ? $"1 {unidad}" : $"{cantidad} {unidad}s";
        }
    }
}
