using Backend.Api.Security;
using Backend.Application.Common;
using Backend.Application.DTO;
using Backend.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Backend.Api.Controllers
{
    [ApiController]
    [AllowAnonymous]
    [Route("api/auth")]
    public class AuthController(IAuthService authService) : Controller
    {
        [EnableRateLimiting(PoliticasLimite.Autenticacion)]
        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginRequest request)
        {
            var result = await authService.LoginAsync(request);
            return result.IsSuccess ? Ok(result.Value) : Problem(detail: result.Error, statusCode: StatusDe(result.ErrorCode), title: result.ErrorCode);
        }

        [EnableRateLimiting(PoliticasLimite.Autenticacion)]
        [HttpPost("verificar-codigo")]
        public async Task<IActionResult> VerificarCodigo(VerifyCodeRequest request)
        {
            var result = await authService.VerifyCodeAsync(request);
            return result.IsSuccess ? Ok(result.Value) : Problem(detail: result.Error, statusCode: StatusDe(result.ErrorCode), title: result.ErrorCode);
        }

        private static int StatusDe(string? errorCode) => errorCode switch
        {
            ErrorCodes.AccountPending or ErrorCodes.AccountRejected or ErrorCodes.AccountSuspended => StatusCodes.Status403Forbidden,
            ErrorCodes.AccountLocked or ErrorCodes.CodeResendTooSoon => StatusCodes.Status429TooManyRequests,
            ErrorCodes.InvalidCode => StatusCodes.Status400BadRequest,
            ErrorCodes.EmailFailed => StatusCodes.Status503ServiceUnavailable,
            _ => StatusCodes.Status401Unauthorized,
        };


        [EnableRateLimiting(PoliticasLimite.Recuperacion)]
        [HttpPost("forgot-password")]
        public async Task<IActionResult> ForgotPassword([FromBody] string correoElectronico)
        {
            await authService.ForgotPasswordAsync(correoElectronico);

            return Ok(new { mensaje = "Si el correo está registrado, te enviamos un enlace para restablecer la contraseña." });
        }

        [EnableRateLimiting(PoliticasLimite.Recuperacion)]
        [HttpPost("reset-password")]
        public async Task<IActionResult> ResetPassword(ResetPassword resetPassword)
        {
            var result = await authService.ResetPasswordAsync(resetPassword.Token, resetPassword.NuevaContrasenia);
            return result.IsSuccess
                ? Ok()
                : Problem(detail: result.Error, statusCode: StatusCodes.Status400BadRequest, title: result.ErrorCode);
        }
    }
}
