export interface User {
  id: number;
  name: string;
  role: string;
  token: string;
}

export interface CodigoPendiente {
  correoEnmascarado: string;
  codigoExpiraEn: string;
  reenvioDisponibleEn: string;
}

export interface SesionIniciada {
  psicopedagogoId: number;
  psicopedagogoName: string;
  rol: string;
  token: string;
}
