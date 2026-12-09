// Relógio da loja. O Brasil não usa horário de verão: America/Sao_Paulo
// fica em UTC−3 o ano inteiro. As contas de calendário usam a data civil
// (o dia 2027-01-01 é sexta em qualquer fuso) e a hora comercial usa o fuso.

export const FUSO = "America/Sao_Paulo";
export const ANO_DO_PLANO = 2027;
export const INICIO_DO_PLANO = "2027-01-01";
export const FIM_DO_PLANO = "2027-12-31";
export const DIAS_DO_PLANO = 365;

export const HORA_ABRE = 9;
export const HORA_FECHA = 19;

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export interface Partes {
  iso: string;
  hora: number;
  minuto: number;
  /** 0 = domingo … 6 = sábado, no calendário de São Paulo. */
  diaSemana: number;
}

export const CHAVE_DO_DIA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"] as const;
export const NOME_DO_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
export const NOME_DO_MES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

export function ehData(valor: string): boolean {
  if (!DATA.test(valor)) return false;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const conferida = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    conferida.getUTCFullYear() === ano &&
    conferida.getUTCMonth() === mes - 1 &&
    conferida.getUTCDate() === dia
  );
}

export function dentroDoPlano(iso: string): boolean {
  return ehData(iso) && iso >= INICIO_DO_PLANO && iso <= FIM_DO_PLANO;
}

export function somarDias(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia + dias));
  const m = String(data.getUTCMonth() + 1).padStart(2, "0");
  const d = String(data.getUTCDate()).padStart(2, "0");
  return `${data.getUTCFullYear()}-${m}-${d}`;
}

/** 0 = domingo. A data é civil, então não depende do fuso. */
export function diaDaSemana(iso: string): number {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
}

export function diaDoAno(iso: string): number {
  const ano = Number(iso.slice(0, 4));
  const inicio = Date.UTC(ano, 0, 1);
  const atual = Date.UTC(ano, Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((atual - inicio) / 86_400_000) + 1;
}

export function partesNoFuso(agora = new Date()): Partes {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: FUSO,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(agora);
  const mapa: Record<string, string> = {};
  for (const parte of partes) mapa[parte.type] = parte.value;
  const iso = `${mapa.year}-${mapa.month}-${mapa.day}`;
  return {
    iso,
    hora: Number(mapa.hour),
    minuto: Number(mapa.minute),
    diaSemana: diaDaSemana(iso),
  };
}

export function hojeNoFuso(agora = new Date()): string {
  return partesNoFuso(agora).iso;
}

/** Abre no dia de hoje. Fora de 2027, encosta no primeiro ou no último dia do plano. */
export function diaInicial(agora = new Date()): string {
  const hoje = hojeNoFuso(agora);
  if (hoje < INICIO_DO_PLANO) return INICIO_DO_PLANO;
  if (hoje > FIM_DO_PLANO) return FIM_DO_PLANO;
  return hoje;
}

export function inicioDaSemana(iso: string): string {
  const semana = diaDaSemana(iso);
  const volta = semana === 0 ? 6 : semana - 1;
  return somarDias(iso, -volta);
}

export function diasDaSemana(iso: string): string[] {
  const segunda = inicioDaSemana(iso);
  return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
}

export function diasDoMes(ano: number, mes: number): string[] {
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, "0");
  const saida: string[] = [];
  for (let dia = 1; dia <= ultimo; dia++) saida.push(`${ano}-${mm}-${String(dia).padStart(2, "0")}`);
  return saida;
}

/** 9h de São Paulo vira o instante UTC correspondente (UTC−3). */
export function instanteNoFuso(iso: string, hora: number, minuto: number): Date {
  const [ano, mes, dia] = iso.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia, hora + 3, minuto, 0));
}

export function dentroDoHorarioComercial(agora = new Date()): boolean {
  const p = partesNoFuso(agora);
  if (p.diaSemana === 0) return false;
  const minutos = p.hora * 60 + p.minuto;
  return minutos >= HORA_ABRE * 60 && minutos < HORA_FECHA * 60;
}

/** Próximo instante em que a loja pode mandar mensagem (seg–sáb, 9h inclusive, 19h exclusive). */
export function proximoHorarioComercial(agora = new Date()): Date {
  if (dentroDoHorarioComercial(agora)) return new Date(agora.getTime());
  const p = partesNoFuso(agora);
  const minutos = p.hora * 60 + p.minuto;
  const cabeHoje = p.diaSemana !== 0 && minutos < HORA_ABRE * 60;
  let iso = p.iso;
  if (!cabeHoje) {
    iso = somarDias(iso, 1);
    if (diaDaSemana(iso) === 0) iso = somarDias(iso, 1);
  }
  return instanteNoFuso(iso, HORA_ABRE, 0);
}

export function formatarDia(iso: string): string {
  if (!ehData(iso)) return iso;
  const [ano, mes, dia] = iso.split("-").map(Number);
  return `${dia} de ${NOME_DO_MES[mes - 1]} de ${ano}`;
}

export function formatarInstante(data: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);
}

export function agoraUtcSql(data = new Date()): string {
  return data.toISOString().slice(0, 19).replace("T", " ");
}

export function dataDeSqlUtc(valor: string): Date {
  return new Date(valor.replace(" ", "T") + "Z");
}

export function reais(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
