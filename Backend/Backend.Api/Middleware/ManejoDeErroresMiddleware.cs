using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Middleware
{
    // Atrapa lo que nadie más atrapó: guarda la excepción completa en el log y le contesta a quien pidió con un error
    // en el mismo formato del resto de la API, sin mostrar detalles internos. El "traceId" permite buscarlo en el archivo de log.
    public class ManejoDeErroresMiddleware(RequestDelegate next, ILogger<ManejoDeErroresMiddleware> logger)
    {
        public async Task InvokeAsync(HttpContext contexto)
        {
            try
            {
                await next(contexto);
            }
            catch (OperationCanceledException) when (contexto.RequestAborted.IsCancellationRequested)
            {
                // El cliente cerró la conexión antes de tiempo: no es un error del servidor.
                logger.LogDebug("Pedido cancelado por el cliente: {Metodo} {Ruta}", contexto.Request.Method, contexto.Request.Path.Value);
            }
            catch (Exception ex)
            {
                var traceId = contexto.TraceIdentifier;
                logger.LogError(ex, "Error no controlado en {Metodo} {Ruta} (traceId {TraceId})",
                    contexto.Request.Method, contexto.Request.Path.Value, traceId);

                // Si ya se empezó a contestar no se puede cambiar la respuesta.
                if (contexto.Response.HasStarted) throw;

                contexto.Response.Clear();
                contexto.Response.StatusCode = StatusCodes.Status500InternalServerError;
                await contexto.Response.WriteAsJsonAsync(new ProblemDetails
                {
                    Status = StatusCodes.Status500InternalServerError,
                    Title = "INTERNAL_ERROR",
                    Detail = "Ocurrió un error inesperado. Intentá de nuevo en unos minutos.",
                    Extensions = { ["traceId"] = traceId },
                });
            }
        }
    }
}
