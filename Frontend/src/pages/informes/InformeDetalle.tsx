import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Alert, Box, Button, Card, Chip, Divider, Stack, Typography } from "@mui/material";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import DownloadIcon from "@mui/icons-material/Download";
import dayjs from "dayjs";
import { BackButton } from "../../components/Common";
import { obtenerInforme } from "../../actions/Informe.action";
import { InformeDetalle as InformeDetalleModel } from "../../models/Sesion.model";
import { formatearEdad } from "../../utils/Edad";
import { periodoInforme } from "../../utils/Periodo";

export default function InformeDetalle() {
  const { id, informeId } = useParams();
  const location = useLocation();
  const [informe, setInforme] = useState<InformeDetalleModel | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    obtenerInforme(informeId!)
      .then((data) => {
        // el informe tiene que ser del paciente de la URL
        if (data.pacienteId !== Number(id)) setError(true);
        else setInforme(data);
      })
      .catch(() => setError(true));
  }, [id, informeId]);

  const fromPaciente = location.state?.from === "paciente";
  const backTo = fromPaciente ? `/pacientes/${id}/informes` : "/informes";
  const backLabel =
    fromPaciente && informe
      ? `Volver a los informes de ${informe.nombre} ${informe.apellido}`
      : fromPaciente
        ? "Volver a los informes del paciente"
        : "Volver a informes";

  // Se usa la impresión del navegador, donde se elige "Guardar como PDF"; el título de la página es el nombre sugerido del archivo.
  const descargarPdf = () => {
    const titulo = document.title;
    document.title = `Informe ${informe!.nombre} ${informe!.apellido} ${dayjs(informe!.periodoHasta).format("DD-MM-YYYY")}`;
    window.print();
    document.title = titulo;
  };

  return (
    <>
      <Box className="no-print">
        <BackButton to={backTo}>{backLabel}</BackButton>
      </Box>

      {error && <Alert severity="error">No encontramos este informe.</Alert>}

      {informe && (
        <Card className="p-8 flex flex-col gap-5">
          <Stack direction="row" useFlexGap className="no-print gap-3 flex-wrap justify-end">
            <Button variant="outlined" startIcon={<DownloadIcon />} onClick={descargarPdf}>
              Descargar PDF
            </Button>
          </Stack>
          <Stack direction="row" className="items-start justify-between">
            <Box>
              <Typography variant="h5" component="h2">
                Informe {periodoInforme(informe.periodoDesde, informe.periodoHasta)}
              </Typography>
              <Typography variant="body2" color="text.secondary" className="mt-1">
                {informe.nombre} {informe.apellido} · DNI {Number(informe.documento).toLocaleString("es-AR")}
                {informe.fechaNacimiento && ` · ${formatearEdad(informe.fechaNacimiento)}`}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Período analizado: {dayjs(informe.periodoDesde).format("DD/MM/YYYY")} -{" "}
                {dayjs(informe.periodoHasta).format("DD/MM/YYYY")}
              </Typography>
            </Box>
            <Chip
              icon={<AutoAwesomeIcon />}
              label="Generado con IA"
              color="primary"
              variant="outlined"
              className="no-print"
            />
          </Stack>
          <Divider />
          <Typography variant="h6" component="h3">
            Informe de evolución
          </Typography>
          {/* pre-line respeta los saltos de línea del informe (títulos y párrafos que escribe la IA). */}
          <Typography variant="body1" className="leading-[26px]" sx={{ whiteSpace: "pre-line" }}>
            {informe.contenido}
          </Typography>
          <Divider />
          <Stack direction="row" spacing={1} className="items-center" sx={{ color: "text.secondary" }}>
            <CalendarTodayOutlinedIcon fontSize="small" />
            <Typography variant="body2">Generado el {dayjs(informe.fechaGeneracion).format("DD/MM/YYYY")}</Typography>
          </Stack>
        </Card>
      )}
    </>
  );
}
