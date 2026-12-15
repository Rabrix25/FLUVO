export interface SubtituloFrase {
  texto: string;
  inicioSeg: number;
  finSeg: number;
}

export interface MetricaEscena {
  etiqueta: string;
  valor: string;
}

export interface Escena {
  id: number;
  etiqueta?: string;
  rol?: "introduccion" | "situacion" | "paso" | "cierre";
  tipoVisual?: "flujo_pasos" | "checklist_accion" | "comparativa_ui" | "stock_pix";
  titulo: string;
  subtitulo?: string;
  consultaPixabay?: string;
  inicioSeg: number;
  finSeg: number;
  imagenArchivo?: string;
  nodos?: string[];
  metricas?: MetricaEscena[];
  subtitulosFrases: SubtituloFrase[];
}

export interface GuionConfig {
  titulo: string;
  audioArchivo: string;
  duracionSeg: number;
  escenas: Escena[];
}
