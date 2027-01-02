using System.Diagnostics;
using System.IdentityModel.Tokens.Jwt;
using Backend.Infrastructure.Security;

namespace Backend.Api.Middleware
{
    // Escribe en el log una línea por cada pedido: método, ruta, código de respuesta, duración, usuario e IP.
    public class RegistroDePedidosMiddleware(RequestDelegate next, ILogger<RegistroDePedidosMiddleware> logger)
    {
        public async Task InvokeAsync(HttpContext contexto)
        {
            // Swagger y las consultas previas de CORS (OPTIONS) del navegador solo agregan ruido.
            if (contexto.Request.Path.StartsWithSegments("/swagger") || HttpMethods.IsOptions(contexto.Request.Method))
            {
                await next(contexto);
                return;
            }

            var reloj = Stopwatch.StartNew();
            try
            {
                await next(contexto);
            }
            finally
            {
                reloj.Stop();
                var estado = contexto.Response.StatusCode;
                var nivel = estado >= 500 ? LogLevel.Error : estado >= 400 ? LogLevel.Warning : LogLevel.Information;
                // La autenticación ya corrió: si hay sesión, se sabe quién fue (id y correo del token). El correo es el de la
                // sesión, nunca lo que se escribió en un formulario.
                var id = contexto.User.FindFirst(JwtTokenGenerator.UserClaim)?.Value;
                var correo = contexto.User.FindFirst(JwtRegisteredClaimNames.Email)?.Value;
                var usuario = id is null ? "-" : correo is null ? id : $"{id} {correo}";

                logger.Log(nivel, "{Metodo} {Ruta} → {Estado} en {Milisegundos} ms (usuario: {Usuario}, IP: {Ip})",
                    contexto.Request.Method, contexto.Request.Path.Value, estado, reloj.ElapsedMilliseconds,
                    usuario, contexto.Connection.RemoteIpAddress);
            }
        }
    }
}
