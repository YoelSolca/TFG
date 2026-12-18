using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Backend.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CodigoVerificacionPorCorreo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DobleFactorHabilitado",
                table: "Usuario");

            migrationBuilder.DropColumn(
                name: "SecretoDobleFactor",
                table: "Usuario");

            migrationBuilder.AddColumn<DateTime>(
                name: "BloqueadoHasta",
                table: "Usuario",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CodigoExpiraEn",
                table: "Usuario",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CodigoHash",
                table: "Usuario",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "IntentosFallidos",
                table: "Usuario",
                type: "int",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BloqueadoHasta",
                table: "Usuario");

            migrationBuilder.DropColumn(
                name: "CodigoExpiraEn",
                table: "Usuario");

            migrationBuilder.DropColumn(
                name: "CodigoHash",
                table: "Usuario");

            migrationBuilder.DropColumn(
                name: "IntentosFallidos",
                table: "Usuario");

            migrationBuilder.AddColumn<bool>(
                name: "DobleFactorHabilitado",
                table: "Usuario",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "SecretoDobleFactor",
                table: "Usuario",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);
        }
    }
}
