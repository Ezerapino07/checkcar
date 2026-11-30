// ============================================================
// Simulación de crédito prendario — sistema francés.
// CFT calculado como TIR del flujo real del cliente: recibe
// (precio − anticipo) y paga cada cuota con intereses, IVA y gastos.
// ============================================================
const IVA = 0.21;

export function simulate({
  precio = 0, anticipo = 0, cuotas = 12, tna = 0,
  quebrantoPct = 0, prendaPct = 0, prendaIncluida = false,
  gastosOtorgamiento = 0, gastoMensual = 0, ivaIntereses = false,
}) {
  const n = Math.max(0, Math.round(cuotas));
  const neto = Math.max(0, precio - anticipo); // lo que efectivamente se financia
  if (!(neto > 0) || !(n > 0) || !(tna >= 0)) return null;

  const quebranto = neto * (quebrantoPct / 100);
  const prenda = prendaIncluida ? precio * (prendaPct / 100) : 0;
  const capital = neto + quebranto + prenda + gastosOtorgamiento;
  const tem = tna / 100 / 12;
  const cuotaPura = tem === 0 ? capital / n : (capital * tem) / (1 - Math.pow(1 + tem, -n));

  const plan = [];
  let saldo = capital;
  let totInteres = 0, totIva = 0, totGastos = 0, totCuotas = 0;
  for (let k = 1; k <= n; k++) {
    const interes = saldo * tem;
    const amortizacion = k === n ? saldo : cuotaPura - interes;
    const iva = ivaIntereses ? interes * IVA : 0;
    const cuota = amortizacion + interes + iva + gastoMensual;
    saldo = Math.max(0, saldo - amortizacion);
    plan.push({ k, amortizacion, interes, iva, gasto: gastoMensual, cuota, saldo });
    totInteres += interes; totIva += iva; totGastos += gastoMensual; totCuotas += cuota;
  }

  // TIR mensual por bisección: VA(cuotas, i) = neto
  const pv = i => plan.reduce((acc, p) => acc + p.cuota / Math.pow(1 + i, p.k), 0);
  let lo = 0, hi = 1;
  if (pv(0) <= neto) { hi = 0; } else {
    for (let it = 0; it < 200; it++) {
      const mid = (lo + hi) / 2;
      if (pv(mid) > neto) lo = mid; else hi = mid;
    }
  }
  const tir = (lo + hi) / 2;

  return {
    neto, quebranto, prenda, gastosOtorgamiento, capital, plan,
    cuotaInicial: plan[0].cuota,
    cuotaFinal: plan[plan.length - 1].cuota,
    cuotaPromedio: totCuotas / n,
    totInteres, totIva, totGastos, totCuotas,
    totalAPagar: totCuotas + anticipo,
    tem: tem * 100,
    tea: (Math.pow(1 + tem, 12) - 1) * 100,
    cftna: tir * 12 * 100,
    cftea: (Math.pow(1 + tir, 12) - 1) * 100,
  };
}
