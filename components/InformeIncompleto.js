import { fechaHoraRD } from "@/lib/avisos-tecnicos";
import { borradorYaTiene } from "@/lib/informe-mantenimiento";

// V151 (nota "App Gus interno" del 29-dic, foto de la 2236: "si el informe está
// empezado, que diga 'incompleto', en vez de así que parece como que no tiene
// nada"): el informe de mantenimiento que ya se empezó y le falta algo (tabla
// informes_borrador). El mismo recuadro en la ficha de la orden (antes decía "a
// medias") y en "Actualizar estado de orden". `children`: el botón.
export default function InformeIncompleto({ borrador, extra = "", children, style }) {
  return (
    <div className="inf-medias" style={style}>
      <div className="inf-medias-t">INFORME DE MANTENIMIENTO · INCOMPLETO</div>
      <div style={{ fontSize: 14, marginTop: 4 }}>
        Guardado el {fechaHoraRD(borrador.actualizado_en)}
        {borrador.nombre ? ` por ${borrador.nombre}` : ""}. {borradorYaTiene(borrador.datos?.informe) || ""} Falta terminarlo.{extra}
      </div>
      {children}
    </div>
  );
}
