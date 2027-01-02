using Backend.Application.Interfaces;
using Microsoft.Extensions.Logging;

namespace Backend.Infrastructure.Email
{
    // Para desarrollo: si no hay un servidor SMTP configurado (Email:Host vacío), los correos no se envían,
    // se escriben en la consola del backend. Así se puede probar el ingreso con código sin servidor de correo.
    public class LogEmailSender(ILogger<LogEmailSender> logger) : IEmailSender
    {
        public Task SendPasswordResetAsync(string correoDestino, string nombre, string token, DateTime venceEl, CancellationToken ct = default)
        {
            logger.LogWarning("[SIN SMTP] Recuperación de contraseña para {Correo}: token {Token} (vence {Vence:dd/MM/yyyy HH:mm})", correoDestino, token, venceEl);
            return Task.CompletedTask;
        }

        public Task SendVerificationCodeAsync(string correoDestino, string nombre, string codigo, DateTime venceEl, CancellationToken ct = default)
        {
            logger.LogWarning("[SIN SMTP] Código de verificación para {Correo}: {Codigo} (vence {Vence:HH:mm})", correoDestino, codigo, venceEl);
            return Task.CompletedTask;
        }
    }
}
