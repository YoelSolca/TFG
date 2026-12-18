using Backend.Application.Common;
using Backend.Application.DTO;
using Backend.Application.Interfaces;
using Backend.Domain.Entities;
using Backend.Domain.Interfaces;
using Microsoft.Extensions.Logging;

namespace Backend.Application.Services
{
    public class AuthService(
        IUsuarioRepository usuarioRepository,
        IPasswordHasher passwordHasher,
        ITokenGenerator tokenGenerator,
        IEmailSender emailSender,
        ILogger<AuthService> logger
        ) : IAuthService
    {
        // Primer factor: correo y contraseña. Si son correctos se envía un código por correo; la sesión (token) recién
        // se entrega en VerifyCodeAsync. Las reglas de intentos, bloqueo y código viven en Usuario.
        public async Task<Result<LoginChallengeResponse>> LoginAsync(LoginRequest request, CancellationToken ct)
        {
            var ahora = DateTime.Now;
            var usuario = await usuarioRepository.GetByEmailForUpdateAsync(request.CorreoElectronico.Trim().ToLowerInvariant(), ct);

            // Con la cuenta bloqueada ni siquiera se mira la contraseña: así no se pueden seguir probando claves durante el bloqueo.
            if (usuario != null && usuario.EstaBloqueado(ahora))
                return Result<LoginChallengeResponse>.Failure(usuario.MensajeDeBloqueo(ahora), ErrorCodes.AccountLocked);

            if (usuario == null || !passwordHasher.Verify(request.Contrasenia, usuario.Contrasenia))
            {
                if (usuario != null)
                {
                    usuario.RegistrarContraseniaIncorrecta(ahora);
                    await usuarioRepository.SaveChangesAsync(ct);

                    if (usuario.EstaBloqueado(ahora))
                    {
                        logger.LogWarning("Cuenta {UsuarioId} bloqueada por intentos fallidos.", usuario.PersonaId);
                        return Result<LoginChallengeResponse>.Failure(usuario.MensajeDeBloqueo(ahora), ErrorCodes.AccountLocked);
                    }
                }

                return Result<LoginChallengeResponse>.Failure("Correo electrónico o contraseña incorrectos.", ErrorCodes.InvalidCredentials);
            }

            // El estado se revela recién con la contraseña correcta: así nadie averigua si un correo existe sin conocer la clave.
            if (usuario.Estado != EstadoCuenta.Aprobado)
            {
                logger.LogWarning("Login rechazado de {UsuarioId}: cuenta {Estado}.", usuario.PersonaId, usuario.Estado);
                return Result<LoginChallengeResponse>.Failure(await MensajeDeCuentaAsync(usuario, ct), CodigoDeCuenta(usuario.Estado));
            }

            var codigo = CodigoVerificacion.Generar();
            var generado = usuario.GenerarCodigo(CodigoVerificacion.Hash(usuario.PersonaId, codigo), ahora);
            if (!generado.EsExitoso)
                return Result<LoginChallengeResponse>.Failure(generado.Error!, ErrorCodes.CodeResendTooSoon);

            await usuarioRepository.SaveChangesAsync(ct);

            try
            {
                await emailSender.SendVerificationCodeAsync(usuario.CorreoElectronico, usuario.Persona.Nombre, codigo, usuario.CodigoExpiraEn!.Value, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // La contraseña ya era correcta, así que acá sí se puede avisar del problema sin revelar nada.
                logger.LogError(ex, "No se pudo enviar el código de verificación al usuario {UsuarioId}", usuario.PersonaId);
                return Result<LoginChallengeResponse>.Failure("No pudimos enviar el código por correo. Intentá de nuevo en unos minutos.", ErrorCodes.EmailFailed);
            }

            logger.LogInformation("Se envió el código de verificación al usuario {UsuarioId}", usuario.PersonaId);

            return Result<LoginChallengeResponse>.Success(new LoginChallengeResponse(
                true, EnmascararCorreo(usuario.CorreoElectronico), usuario.CodigoExpiraEn!.Value, usuario.ReenvioDisponibleEn!.Value));
        }

        // Segundo factor: con el código correcto el ingreso se completa y recién ahí se entrega el token.
        public async Task<Result<LoginResponse>> VerifyCodeAsync(VerifyCodeRequest request, CancellationToken ct)
        {
            var ahora = DateTime.Now;
            var usuario = await usuarioRepository.GetByEmailForUpdateAsync(request.CorreoElectronico.Trim().ToLowerInvariant(), ct);

            // Si el correo no existe se responde igual que con un código vencido.
            if (usuario == null)
                return Result<LoginResponse>.Failure("El código venció. Pedí uno nuevo.", ErrorCodes.InvalidCode);

            var verificado = usuario.VerificarCodigo(CodigoVerificacion.Hash(usuario.PersonaId, request.Codigo), ahora);

            // Se guarda siempre: un código incorrecto suma un intento y el último puede bloquear la cuenta.
            await usuarioRepository.SaveChangesAsync(ct);

            if (!verificado.EsExitoso)
            {
                if (usuario.EstaBloqueado(ahora))
                    logger.LogWarning("Cuenta {UsuarioId} bloqueada por códigos incorrectos.", usuario.PersonaId);

                return Result<LoginResponse>.Failure(verificado.Error!, usuario.EstaBloqueado(ahora) ? ErrorCodes.AccountLocked : ErrorCodes.InvalidCode);
            }

            // Entre el primer y el segundo paso el administrador pudo haber suspendido la cuenta.
            if (usuario.Estado != EstadoCuenta.Aprobado)
                return Result<LoginResponse>.Failure(await MensajeDeCuentaAsync(usuario, ct), CodigoDeCuenta(usuario.Estado));

            var (token, expiresAt) = tokenGenerator.Generate(usuario);

            logger.LogInformation("Usuario {UsuarioId} ingresó con doble factor.", usuario.PersonaId);

            return Result<LoginResponse>.Success(new LoginResponse(token, expiresAt, usuario.PersonaId, usuario.Persona.Nombre + " " + usuario.Persona.Apellido, usuario.Estado, usuario.Rol));
        }

        // "pia.martinez@gmail.com" -> "pi••••••••••@gmail.com"
        private static string EnmascararCorreo(string correo)
        {
            var arroba = correo.IndexOf('@');
            var usuario = arroba < 0 ? correo : correo[..arroba];
            var dominio = arroba < 0 ? string.Empty : correo[arroba..];
            return $"{usuario[..Math.Min(2, usuario.Length)]}{new string('•', Math.Max(2, usuario.Length - 2))}{dominio}";
        }

        private static string CodigoDeCuenta(EstadoCuenta estado) => estado switch
        {
            EstadoCuenta.Rechazado => ErrorCodes.AccountRejected,
            EstadoCuenta.Suspendido => ErrorCodes.AccountSuspended,
            _ => ErrorCodes.AccountPending,
        };

        // Lo que ve la persona al intentar entrar: qué pasó con su cuenta y, si el administrador lo escribió, por qué.
        private async Task<string> MensajeDeCuentaAsync(Usuario usuario, CancellationToken ct)
        {
            if (usuario.Estado == EstadoCuenta.Pendiente)
                return "Tu solicitud todavía está pendiente de aprobación. Te avisaremos cuando un administrador la revise.";

            var mensaje = usuario.Estado == EstadoCuenta.Rechazado
                ? "Tu solicitud de registro fue rechazada."
                : "Tu cuenta está suspendida.";
            var motivo = await usuarioRepository.GetUltimoMotivoAsync(usuario.PersonaId, usuario.Estado, ct);
            return string.IsNullOrWhiteSpace(motivo) ? mensaje : $"{mensaje} Motivo: {motivo.Trim()}";
        }

        public async Task ForgotPasswordAsync(string correoElectronico, CancellationToken ct = default)
        {
            var existing = await usuarioRepository.GetByEmailAsync(correoElectronico.Trim().ToLowerInvariant(), ct);

            // Si el correo no existe no se hace nada y se responde igual que si existiera,
            // para que no se pueda averiguar qué correos están registrados.
            if (existing == null)
            {
                logger.LogInformation("Se pidió recuperar la contraseña de un correo que no está registrado.");
                return;
            }

            var (token, expiresAt) = tokenGenerator.GenerateResetToken();

            // En la base queda el hash; el token en sí solo viaja en el correo.
            await usuarioRepository.UpdateUsuariopAsync(existing.PersonaId, ResetTokenHash.Compute(token), expiresAt, ct);

            try
            {
                await emailSender.SendPasswordResetAsync(existing.CorreoElectronico, existing.Persona.Nombre, token, expiresAt, ct);
                logger.LogInformation("Se envió el correo de recuperación de contraseña al usuario {UsuarioId}", existing.PersonaId);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Si fallara el envío y se respondiera con error, quedaría claro que el correo existe.
                logger.LogError(ex, "No se pudo enviar el correo de recuperación al usuario {UsuarioId}", existing.PersonaId);
            }
        }

        public async Task<Result<bool>> ResetPasswordAsync(string token, string nuevaContrasenia, CancellationToken ct = default)
        {
            var restablecida = await usuarioRepository.ValidatePasswordResetTokenAsync(ResetTokenHash.Compute(token), nuevaContrasenia, ct);

            return restablecida
                ? Result<bool>.Success(true)
                : Result<bool>.Failure("El enlace no es válido o ya venció. Pedí uno nuevo.", ErrorCodes.InvalidToken);
        }
    }
}
