using Backend.Application.Common;
using Backend.Application.DTO;

namespace Backend.Application.Interfaces
{
    public interface IAuthService
    {
        // Primer paso: valida correo y contraseña y envía el código por correo. No devuelve token.
        // Llamarlo de nuevo con las mismas credenciales sirve para reenviar el código (respeta la espera de 30 segundos).
        Task<Result<LoginChallengeResponse>> LoginAsync(LoginRequest request, CancellationToken ct = default);
        // Segundo paso: con el código correcto se devuelve el token de sesión.
        Task<Result<LoginResponse>> VerifyCodeAsync(VerifyCodeRequest request, CancellationToken ct = default);
        // No devuelve resultado a propósito: la respuesta es la misma exista o no el correo.
        Task ForgotPasswordAsync(string correoElectronico, CancellationToken ct = default);
        Task<Result<bool>> ResetPasswordAsync(string token, string nuevaContrasenia, CancellationToken ct = default);
    }
}
