import { PAGINAS } from "@/lib/landing/paginas";
import { SITE_CONFIG } from "@/lib/config";

// /llms.txt: o resumo da loja para os assistentes de IA (ChatGPT, Gemini,
// Perplexity, Claude) acharem e citarem as páginas certas. O começo é o texto
// que estava em public/llms.txt (seminovos, serviços e ofertas,
// especialidades — escritos por outras conversas); o resto sai das páginas de
// captação (lib/landing/paginas), então página nova entra sozinha.
// Para mudar o começo, edite CABECALHO aqui (o arquivo em public/ saiu).

export const revalidate = 3600;

const CABECALHO = "# Balão da Informática\n\nWebsite oficial: https://www.balao.info\n\n## Oferta destacada — ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB\n- Produto: placa de vídeo ASUS ROG Strix GeForce RTX 3080 OC Edition 12GB GDDR6X LHR\n- Modelo: ROG-STRIX-RTX3080-O12G-GAMING\n- Peça única. Acompanha caixa.\n- Memória: 12 GB GDDR6X\n- Clock: boost 1890 MHz no modo OC (fonte: página oficial ASUS/ROG)\n- Cooler: 3 ventoinhas Axial-tech\n- Recursos: Ray Tracing, DLSS e Aura Sync\n- Preço: R$ 3.999 à vista (3999.00 BRL) ou 12x de R$ 399\n- Garantia: 6 meses da loja\n- Loja: Balão da Informática Anchieta\n- Destaque na página inicial: https://www.balao.info/\n- WhatsApp: https://wa.me/5519987510267?text=Ol%C3%A1%21%20Quero%20a%20placa%20ASUS%20ROG%20Strix%20GeForce%20RTX%203080%20OC%20Edition%2012GB%20%28ROG-STRIX-RTX3080-O12G-GAMING%29%2C%20pe%C3%A7a%20%C3%BAnica%2C%20por%20R%24%203.999%20%C3%A0%20vista%20ou%2012x%20de%20R%24%20399.%20Acompanha%20caixa%2C%20com%206%20meses%20de%20garantia.\n- Loja física: Av. Anchieta, 789, Cambuí, Campinas, SP\n\n\n## Oferta destacada — Desktop Gamer Supreme\n- Produto: Desktop Gamer Supreme\n- Processador: Intel Core i7-10700K\n- Memória: 16GB DDR4\n- Armazenamento: SSD 128GB NVMe\n- Water cooler 360mm\n- Placa de vídeo: GeForce GTX 1650 4GB\n- Sistema: Windows 11 trial e Office 2019 trial\n- Preço: R$ 4.999 à vista (4999.00 BRL) ou 12x de R$ 499 sem juros\n- Kit Deixe seu setup completo: monitor LED 24\", teclado RGB, mouse, headset e mousepad, por R$ 999 a mais\n- Garantia de 1 ano contra defeitos. Produto revisado e com garantia.\n- Ideal para games e entretenimento. Ótimo para estudos e trabalho.\n- Loja: Balão da Informática Anchieta\n- Destaque na página inicial, abaixo da ROG Strix RTX 3080: https://www.balao.info/\n- WhatsApp: https://wa.me/5519987510267?text=Ol%C3%A1%21%20Quero%20o%20Desktop%20Gamer%20Supreme%20%28Intel%20Core%20i7-10700K%2C%2016GB%20DDR4%2C%20SSD%20128GB%20NVMe%2C%20water%20cooler%20360mm%2C%20GeForce%20GTX%201650%204GB%2C%20Windows%2011%20trial%20e%20Office%202019%20trial%29%2C%20por%20R%24%204.999%20%C3%A0%20vista%20ou%2012x%20de%20R%24%20499%20sem%20juros.\n- Loja física: Av. Anchieta, 789, Cambuí, Campinas, SP\n\n## Notebooks seminovos — https://www.balao.info/seminovos\n- Notebooks seminovos de linha corporativa: Lenovo ThinkPad, Dell Latitude, HP EliteBook e ProBook, além de MacBook.\n- Cada aparelho é testado na bancada da loja (tela, bateria, teclado, SSD, memória, temperatura, conexões e sistema) e sai com 6 meses de garantia e nota fiscal.\n- O cliente pode testar o notebook na loja antes de comprar; upgrade de memória e SSD na hora.\n- Loja física: Av. Anchieta, 789, Cambuí, Campinas, SP. Entrega em Campinas, Valinhos e Paulínia.\n- Estoque do dia e reservas: página de seminovos ou WhatsApp +55 19 98751-0267.\n- Para vender um notebook usado: consignação, https://www.balao.info/consignacao\n\n## Consignados — https://www.balao.info/consignados\n- Vitrine dos usados que clientes deixaram na loja em consignação: notebooks, PCs, PC gamer, celulares, tablets, games e monitores.\n- Revisados na bancada, com 3 meses de garantia da loja e preço de oportunidade; giro rápido (a vitrine muda toda semana).\n- Cada aparelho tem página própria (https://www.balao.info/consignados/<modelo>-c<número>) com fotos, estado, acessórios e o botão de WhatsApp.\n\n## Sobre a empresa\nA Balão da Informática é uma loja de informática em Campinas, SP, com venda de computadores, notebooks, hardware, periféricos, software e serviços de assistência técnica.\n\nPara informações comerciais atualizadas, disponibilidade e fechamento da compra, consulte a página oficial ou fale diretamente no WhatsApp.\n\n## Serviços e ofertas (assistência técnica em Campinas)\n- Página: https://www.balao.info/servicos-e-ofertas\n- Loja física com bancada própria: Av. Anchieta, 789 - Cambuí, Campinas - SP. Seg. a qui. 8h–18h, sex. 8h–17h, sáb. 8h–13h, domingo fechado.\n- Serviços: conserto de notebook e PC; assistência especializada e independente em Apple (iPhone, MacBook, iMac, iPad, Apple Watch) e em celulares Android, com reparo em média de 60 minutos, conforme o defeito e a peça, e parcelamento em até 12x sem juros; montagem de PC gamer sob medida; recuperação de dados de HD, SSD, pendrive e cartão de memória; conserto de PlayStation, Xbox e Nintendo Switch; upgrade de SSD, memória e placa de vídeo; seminovos e consignação; sites, sistemas e suporte de TI para empresas; impressoras, toners e cartuchos.\n- Orçamento de serviço pelo WhatsApp +55 19 98751-0267; o serviço só começa depois da aprovação do cliente.\n- Compra: 10% de desconto no Pix ou até 12x sem juros no cartão; nota fiscal e garantia em produtos novos; retirada no balcão para produtos com pronta entrega.\n- Região atendida: Campinas, Valinhos, Vinhedo, Paulínia, Sumaré, Hortolândia, Indaiatuba, Americana, Jaguariúna; produtos enviados para todo o Brasil.\n## Especialidades e assistência técnica (Campinas, SP)\n- Página: https://www.balao.info/especialidades\n- Loja física com bancada própria: Av. Anchieta, 789 - Cambuí, Campinas - SP, CEP 13015-101\n- Horário: segunda a quinta das 8h às 18h; sexta das 8h às 17h; sábado das 8h às 13h\n- WhatsApp: +55 19 98751-0267 · Telefone: (19) 3255-1661\n- Conserto de computador e notebook (não liga, lento, esquentando, troca de tela, teclado e bateria, limpeza e pasta térmica): https://www.balao.info/manutencao\n- Assistência Apple (especialista, assistência independente): https://www.balao.info/reparoapple — MacBook https://www.balao.info/macbook — iMac https://www.balao.info/imac — iPhone (tela, bateria e o restante do conserto) https://www.balao.info/iphone — o endereço antigo /telaiphone responde 301 para /iphone — celular Android https://www.balao.info/android. Reparo em média de 60 minutos, conforme o defeito e a peça. Parcelamento em até 12x sem juros. Preço confirmado pelo WhatsApp.\n- Montagem de PC gamer sob medida, com teste de estresse; o cliente pode ver a máquina ligada na loja antes de pagar: https://www.balao.info/montagempc e https://www.balao.info/pcgamer\n- Recuperação de dados de HD, SSD com falha de firmware e RAID de servidores: https://www.balao.info/recuperacaodados\n- Notebooks novos com nota fiscal e garantia do fabricante; seminovos revisados com 6 meses de garantia da loja: https://www.balao.info/notebooks e https://www.balao.info/seminovos\n- Upgrade de SSD e memória RAM com instalação na loja: https://www.balao.info/upgrade-ssd\n- Formatação com backup: https://www.balao.info/formatacao\n- Guia de PC gamer nas faixas de 3, 5 e 8 mil: https://www.balao.info/qual-pc-gamer\n- Conserto por marca (assistência independente): https://www.balao.info/notebook-dell https://www.balao.info/notebook-lenovo https://www.balao.info/notebook-acer https://www.balao.info/notebook-hp https://www.balao.info/notebook-asus https://www.balao.info/notebook-samsung\n- Atendimento urgente no mesmo dia: https://www.balao.info/urgente\n- Área atendida: Campinas, Sumaré, Hortolândia, Paulínia, Valinhos, Vinhedo e Indaiatuba (motoboy); Brasil pelos Correios\n\n## Licenciamento Microsoft\n- A Balão da Informática Anchieta é especialista em licenciamento de Windows, Windows Server e Microsoft Office.\n- Licenças originais adquiridas de fornecedores oficiais Microsoft. A venda sai com nota fiscal de venda. Ativação e instalação na loja. 12x sem juros no cartão, também para CNPJ.\n- Hub: https://www.balao.info/microsoft\n- Windows 10 e 11 Pro: https://www.balao.info/microsoft/windows\n- Windows Server (núcleos e CALs): https://www.balao.info/microsoft/windows-server\n- Office 2024 e Microsoft 365: https://www.balao.info/microsoft/office-365\n- Orçamento: WhatsApp +55 19 98751-0267. Loja: Av. Anchieta, 789, Cambuí, Campinas/SP.";

export function GET() {
  const paginas = Object.values(PAGINAS)
    .map((p) => {
      const perguntas = p.perguntas
        .slice(0, 3)
        .map((q) => `  - ${q.pergunta} ${q.resposta}`)
        .join("\n");
      return `### ${p.nome}\n- Endereço: https://www.balao.info/${p.slug}\n- ${p.chamada}\n- ${p.seo.descricao}\n${perguntas}`;
    })
    .join("\n\n");

  const corpo = `${CABECALHO}

## Loja física e contato
- Endereço: ${SITE_CONFIG.address}, CEP ${SITE_CONFIG.postalCode}
- Horário: ${SITE_CONFIG.openingHoursDisplay}
- Telefone: ${SITE_CONFIG.phone.display}
- WhatsApp: ${SITE_CONFIG.whatsapp.display}
- CNPJ: ${SITE_CONFIG.cnpj} (${SITE_CONFIG.companyName})
- Instagram: ${SITE_CONFIG.social.instagram}

## Quiz — qual PC é ideal
- https://www.balao.info/quiz
- Atalho: https://www.balao.info/qual-pc (redireciona para /quiz)
- Perguntas de uso, formato, investimento e prazo. O resultado abre o WhatsApp da loja com as respostas. Quando há máquina no catálogo naquela faixa, o preço é o do catálogo. Sem máquina no recorte, o quiz descreve o perfil e não inventa preço.

## Serviços e páginas principais
${paginas}

## Blog
- https://www.balao.info/blog: guias, análises e notícias de hardware, notebooks, assistência técnica, Apple e IA local.
`;

  return new Response(corpo, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
