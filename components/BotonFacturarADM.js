// V143 / V148 (maquetas V183, V187 y V188, "sí ok"): botón de ADM Cloud sin
// funcionar todavía, solo para ver cómo quedará. Va siempre junto al No. de
// factura: en la ficha de la orden (al lado de "Factura") y al cerrar la orden
// (al lado de donde se escribe el No. de factura).
export default function BotonFacturarADM({ className = "" }) {
  return (
    <button type="button" className={`btn secondary btn-adm-off ${className}`} disabled title="Próximamente: facturar en ADM Cloud">
      Facturar en ADM · Próximamente
    </button>
  );
}
