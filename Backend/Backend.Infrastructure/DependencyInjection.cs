using Backend.Application.Interfaces;
using Backend.Application.Options;
using Backend.Domain.Interfaces;
using Backend.Infrastructure.Ai;
using Backend.Infrastructure.Data;
using Backend.Infrastructure.Email;
using Backend.Infrastructure.Repositories;
using Backend.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Backend.Infrastructure
{
    public static class DependencyInjection
    {
        public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
        {
            services.AddDbContext<AppDbContext>(options =>
            {
                options.UseSqlServer(configuration.GetConnectionString("DefaultConnection"),
                sql => sql.EnableRetryOnFailure());
            });

            services.AddScoped<DevelopmentDataSeeder>();
            services.AddScoped<IPersonaRepository, PersonaRepository>();
            services.AddScoped<IPsicopedagogoRepository, PsicopedagogoRepository>();
            services.AddScoped<IPacienteRepository, PacienteRepository>();
            services.AddScoped<IUsuarioRepository, UsuarioRepository>();
            services.AddScoped<IPasswordHasher, BCryptPasswordHasher>();
            services.AddScoped<ITokenGenerator, JwtTokenGenerator>();
            services.AddScoped<IEjercicioRepository, EjercicioRepository>();
            services.AddScoped<ISesionRepository, SesionRepository>();
            services.AddScoped<IMetricaRepository, MetricaRepository>();
            services.AddScoped<IResultadoRepository, ResultadoRepository>();
            services.AddScoped<IInformeRepository, InformeRepository>();

            services.Configure<EmailOptions>(configuration.GetSection(EmailOptions.SectionName));
           
            if (string.IsNullOrWhiteSpace(configuration[$"{EmailOptions.SectionName}:Host"]))
                services.AddScoped<IEmailSender, LogEmailSender>();
            else
                services.AddScoped<IEmailSender, SmtpEmailSender>();

            services.Configure<AnthropicOptions>(configuration.GetSection(AnthropicOptions.SectionName));
            services.AddScoped<IInformeGenerador, ClaudeInformeGenerador>();

            return services;
        }
    }
}
