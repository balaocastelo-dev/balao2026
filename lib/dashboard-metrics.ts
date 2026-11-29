import { turso, isTursoActive } from "@/lib/turso";
import { garantirEsquemaDoTrafego } from "@/lib/trafego-esquema";
import { filtroSargavel } from "@/lib/trafego";

type OrderItemRow = {
  product_name: string | null;
  quantity: number | null;
};

type OrderRow = {
  id: string;
  total: number | string | null;
  created_at: string;
  status: string | null;
  payment_method: string | null;
  seller_id: string | null;
  order_items: OrderItemRow[] | null;
};

type SellerRow = {
  id: string;
  nome: string | null;
  meta_valor: number | null;
};

export type DashboardMetrics = {
  totalOrders: number;
  orders24h: number;
  ordersGrowth: number;
  totalRevenue: number;
  revenue24h: number;
  revenueGrowth: number;
  totalVisits: number;
  visits24h: number;
  visitsGrowth: number;
  conversionRate: number;
  ticketAverage: number;
  topProducts: { name: string; quantity: number }[];
  salesBySeller: { name: string; value: number; goal: number }[];
  paymentMethods: { name: string; value: number }[];
  salesByHour: { hour: string; value: number }[];
  serviceOrders: { total: number; revenue: number };
  leadKpis?: {
    total: number;
    last24h: number;
    conversionRate: number;
    formSuccesses: number;
    whatsappClicks: number;
    phoneClicks: number;
    emailClicks: number;
    sectionViews: number;
  };
  leadBreakdown?: { name: string; value: number }[];
  topLeadSources?: { name: string; value: number }[];
  topLeadPages?: { name: string; value: number }[];
  topLeadCities?: { name: string; value: number }[];
  /** Falha de um bloco. Os outros números continuam. */
  avisos?: { pedidos?: string; visitas?: string; servicos?: string; vendedores?: string };
};

const EMPTY_METRICS: DashboardMetrics = {
  totalOrders: 0,
  orders24h: 0,
  ordersGrowth: 0,
  totalRevenue: 0,
  revenue24h: 0,
  revenueGrowth: 0,
  totalVisits: 0,
  visits24h: 0,
  visitsGrowth: 0,
  conversionRate: 0,
  ticketAverage: 0,
  topProducts: [],
  salesBySeller: [],
  paymentMethods: [],
  salesByHour: Array.from({ length: 24 }, (_, h) => ({
    hour: `${h.toString().padStart(2, "0")}:00`,
    value: 0,
  })),
  serviceOrders: { total: 0, revenue: 0 },
};

function ensureDashboardAdminConfigured(): boolean {
  return isTursoActive();
}

export async function getDashboardMetrics(params: {
  startDate?: string | null;
  endDate?: string | null;
}): Promise<DashboardMetrics> {
  if (!ensureDashboardAdminConfigured()) {
    return { ...EMPTY_METRICS };
  }

  const { startDate, endDate } = params;
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

  try {
    return await getDashboardMetricsTurso({ startDate, endDate, oneDayAgo });
  } catch (tursoErr) {
    console.error("[dashboard] Turso metrics failed:", tursoErr);
    return { ...EMPTY_METRICS };
  }
}

async function getDashboardMetricsTurso(opts: {
  startDate?: string | null;
  endDate?: string | null;
  oneDayAgo: string;
}): Promise<DashboardMetrics> {
  const { startDate, endDate, oneDayAgo } = opts;
  const avisos: NonNullable<DashboardMetrics["avisos"]> = {};
  const dataDe = (valor: string | null | undefined) => {
    if (!valor) return null;
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? null : data;
  };
  const dateArgs: any[] = [];
  let dateWhere = "1=1";
  if (startDate) {
    dateWhere += " AND o.created_at >= ?";
    dateArgs.push(startDate);
  }
  if (endDate) {
    dateWhere += " AND o.created_at <= ?";
    dateArgs.push(endDate);
  }

  const ordersSql = `
    SELECT o.id, o.total, o.created_at, o.status, o.payment_method, o.seller_id
    FROM orders o
    WHERE (o.status IS NULL OR o.status NOT IN ('cancelled','pending'))
      AND ${dateWhere}
    ORDER BY o.created_at DESC
  `;
  let ordersRes: { rows: Record<string, unknown>[] } = { rows: [] };
  try {
    ordersRes = await turso.execute({ sql: ordersSql, args: dateArgs });
  } catch (e) {
    console.warn("[dashboard] pedidos indisponíveis");
    avisos.pedidos = "Não foi possível ler pedidos e faturamento agora.";
  }
  const orderIds = ordersRes.rows.map((r: any) => r.id);

  let orderItemsByOrder: Record<string, OrderItemRow[]> = {};
  if (orderIds.length > 0) {
    try {
      const placeholders = orderIds.map(() => "?").join(",");
      const itemsRes = await turso.execute({
        sql: `SELECT order_id, product_name, quantity FROM order_items WHERE order_id IN (${placeholders})`,
        args: orderIds,
      });
      for (const row of itemsRes.rows as any[]) {
        const oid = String(row.order_id);
        if (!orderItemsByOrder[oid]) orderItemsByOrder[oid] = [];
        orderItemsByOrder[oid].push({
          product_name: row.product_name ? String(row.product_name) : null,
          quantity: row.quantity != null ? Number(row.quantity) : null,
        });
      }
    } catch (e) {
      console.warn("[dashboard] itens dos pedidos indisponíveis");
      avisos.pedidos = avisos.pedidos || "Não foi possível ler os itens dos pedidos agora.";
    }
  }

  const orders: OrderRow[] = (ordersRes.rows as any[]).map((r) => ({
    id: String(r.id),
    total: r.total,
    created_at: String(r.created_at),
    status: r.status ? String(r.status) : null,
    payment_method: r.payment_method ? String(r.payment_method) : null,
    seller_id: r.seller_id ? String(r.seller_id) : null,
    order_items: orderItemsByOrder[String(r.id)] || null,
  }));

  const totalOrders = orders.length;
  const totalRevenue = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  let orders24h = 0;
  let revenue24h = 0;
  try {
    const recentSql = `
      SELECT id, total FROM orders
      WHERE (status IS NULL OR status NOT IN ('cancelled','pending'))
        AND created_at >= ?
    `;
    const recentRes = await turso.execute({ sql: recentSql, args: [oneDayAgo] });
    const recentOrders = recentRes.rows as unknown as Array<{ id: string; total: any }>;
    orders24h = recentOrders.length;
    revenue24h = recentOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  } catch (e) {
    console.warn("[dashboard] pedidos das últimas 24h indisponíveis");
    avisos.pedidos = avisos.pedidos || "Não foi possível ler os pedidos das últimas 24 horas.";
  }

  let totalVisits = 0;
  let visits24h = 0;
  try {
    await garantirEsquemaDoTrafego();
    const periodo = filtroSargavel("ts", dataDe(startDate), dataDe(endDate));
    const totalVisitsRes = await turso.execute({
      sql: `SELECT COUNT(*) as c FROM site_visits WHERE ${periodo.sql}`,
      args: periodo.args,
    });
    totalVisits = Number((totalVisitsRes.rows[0] as any)?.c || 0);

    const ultimas = filtroSargavel("ts", dataDe(oneDayAgo), new Date());
    const visits24hRes = await turso.execute({
      sql: `SELECT COUNT(*) as c FROM site_visits WHERE ${ultimas.sql}`,
      args: ultimas.args,
    });
    visits24h = Number((visits24hRes.rows[0] as any)?.c || 0);
  } catch (e) {
    console.warn("[dashboard] site_visits table missing or error:", (e as any).message);
    avisos.visitas = "Não foi possível ler as visitas agora.";
  }

  let serviceOrdersTotal = 0;
  let serviceOrdersRevenue = 0;
  try {
    const serviceWhereArgs: any[] = [];
    let serviceWhere = "1=1";
    if (startDate) {
      serviceWhere += " AND created_at >= ?";
      serviceWhereArgs.push(startDate);
    }
    if (endDate) {
      serviceWhere += " AND created_at <= ?";
      serviceWhereArgs.push(endDate);
    }
    const weeklySql = `SELECT labor_income, parts_income, created_at FROM weekly_orders WHERE ${serviceWhere}`;
    const serviceRes = await turso.execute({ sql: weeklySql, args: serviceWhereArgs });
    const serviceRows = serviceRes.rows as any[];
    serviceOrdersTotal = serviceRows.length;
    serviceOrdersRevenue = serviceRows.reduce((s, r) => {
      return s + (Number(r.labor_income) || 0) + (Number(r.parts_income) || 0);
    }, 0);
  } catch (e) {
    console.warn("[dashboard] weekly_orders missing:", (e as any).message);
    avisos.servicos = "Não foi possível ler as ordens de serviço agora.";
  }

  const productMap = new Map<string, number>();
  orders.forEach((o) => {
    o.order_items?.forEach((it) => {
      if (!it.product_name) return;
      const q = productMap.get(it.product_name) || 0;
      productMap.set(it.product_name, q + (it.quantity || 1));
    });
  });
  const topProducts = Array.from(productMap.entries())
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const sellerSalesMap = new Map<string, number>();
  orders.forEach((o) => {
    if (!o.seller_id) return;
    const cur = sellerSalesMap.get(o.seller_id) || 0;
    sellerSalesMap.set(o.seller_id, cur + (Number(o.total) || 0));
  });

  let sellersRows: SellerRow[] = [];
  try {
    const sellersRes = await turso.execute("SELECT id, nome, meta_valor FROM arena_vendedores");
    sellersRows = (sellersRes.rows as any[]).map((r) => ({
      id: String(r.id),
      nome: r.nome ? String(r.nome) : null,
      meta_valor: r.meta_valor != null ? Number(r.meta_valor) : null,
    }));
  } catch (e) {
    console.warn("[dashboard] arena_vendedores missing:", (e as any).message);
    avisos.vendedores = "Não foi possível ler os vendedores agora.";
  }
  const salesBySeller = sellersRows
    .map((s) => ({
      name: s.nome || "Sem nome",
      value: sellerSalesMap.get(s.id) || 0,
      goal: s.meta_valor || 0,
    }))
    .sort((a, b) => b.value - a.value);

  const paymentMap = new Map<string, number>();
  orders.forEach((o) => {
    const method = o.payment_method || "Outros";
    paymentMap.set(method, (paymentMap.get(method) || 0) + (Number(o.total) || 0));
  });
  const paymentMethods = Array.from(paymentMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const salesByHourMap = new Map<number, number>();
  for (let h = 0; h < 24; h++) salesByHourMap.set(h, 0);
  orders.forEach((o) => {
    const hour = new Date(o.created_at).getHours();
    salesByHourMap.set(hour, (salesByHourMap.get(hour) || 0) + (Number(o.total) || 0));
  });
  const salesByHour = Array.from(salesByHourMap.entries())
    .map(([hour, value]) => ({ hour: `${hour.toString().padStart(2, "0")}:00`, value }))
    .sort((a, b) => parseInt(a.hour, 10) - parseInt(b.hour, 10));

  const ticketAverage = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const conversionRate = totalVisits > 0 ? (totalOrders / totalVisits) * 100 : 0;

  return {
    totalOrders,
    orders24h,
    ordersGrowth: 0,
    totalRevenue,
    revenue24h,
    revenueGrowth: 0,
    totalVisits,
    visits24h,
    visitsGrowth: 0,
    conversionRate,
    ticketAverage,
    topProducts,
    salesBySeller,
    paymentMethods,
    salesByHour,
    serviceOrders: { total: serviceOrdersTotal, revenue: serviceOrdersRevenue },
    ...(Object.keys(avisos).length ? { avisos } : {}),
  };
}
